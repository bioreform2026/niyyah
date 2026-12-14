import "server-only";
import { and, desc, isNotNull, isNull, lt, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { TABLES, encode, encryptBytes, type BackupDoc } from "./backup-format";
import { offsiteConfigured, offsitePut } from "./offsite";
import { copyFile, listFiles, putFile, readFile, removeFiles } from "./store";

const KEEP_DAILY = 30, KEEP_MONTHLY = 12, BIN_DAYS = 30;

/** Dump every table, encrypt, store, apply retention, protect files. Never throws: the result is logged. */
export async function runBackup(kind: "nightly" | "manual") {
  const started = new Date();
  try {
    const tables: BackupDoc["tables"] = {};
    let rows = 0;
    for (const [name] of TABLES) {
      // Postgres builds the JSON itself, so timestamps keep their microseconds and jsonb stays exact
      const res = await db.execute(sql.raw(`SELECT coalesce(json_agg(t), '[]'::json) AS rows FROM "${name}" t`));
      const first = (Array.isArray(res) ? res[0] : (res as unknown as { rows: { rows: unknown }[] }).rows[0]) as { rows: unknown };
      const list = (typeof first.rows === "string" ? JSON.parse(first.rows) : first.rows) as Record<string, unknown>[];
      tables[name] = list;
      rows += list.length;
    }
    const file = encode({ format: "niyyah-backup", version: 2, createdAt: started.toISOString(), tables });
    const stamp = started.toISOString().slice(0, 16).replace(/[:T]/g, "-"); // 2026-12-09-21-30
    const daily = `backups/daily/${stamp}.nyb`;
    await putFile(daily, file);

    // first backup of each month is also kept as the monthly copy
    const month = started.toISOString().slice(0, 7);
    const monthly = await listFiles("backups/monthly/");
    if (!monthly.some((f) => f.pathname.includes(`/${month}`))) await putFile(`backups/monthly/${month}.nyb`, file);

    await prune("backups/daily/", KEEP_DAILY);
    await prune("backups/monthly/", KEEP_MONTHLY);

    // the same encrypted file goes to a second provider; a failure here is recorded, not hidden
    let offsite: string;
    try { offsite = await offsitePut(`app/daily/${stamp}.nyb`, file); }
    catch (e) { offsite = e instanceof Error ? e.message.slice(0, 300) : "Off-site upload failed"; }

    const files = await protectFiles();
    await db.insert(schema.backupRuns).values({ kind, pathname: daily, bytes: file.length, rows, files, ok: true, offsite });
    return { ok: true as const, pathname: daily, bytes: file.length, rows, files, offsite };
  } catch (e) {
    const error = e instanceof Error ? e.message.slice(0, 500) : "Unknown error";
    await db.insert(schema.backupRuns).values({ kind, ok: false, error }).catch(() => {});
    return { ok: false as const, error };
  }
}

async function prune(prefix: string, keep: number) {
  const all = (await listFiles(prefix)).sort((a, b) => b.pathname.localeCompare(a.pathname));
  await removeFiles(all.slice(keep).map((f) => f.pathname));
}

/** Copy every attachment into backups/files once, and empty the 30-day bin. Returns copies made. */
async function protectFiles() {
  const atts = await db.select({ id: schema.attachments.id, url: schema.attachments.url }).from(schema.attachments);
  const have = new Set((await listFiles("backups/files/")).map((f) => f.pathname));
  let made = 0;
  for (const a of atts) {
    const to = `backups/files/${a.id}`;
    if (have.has(to)) continue;
    try { if (await copyFile(a.url, to)) made++; } catch { /* retried next night */ }
  }
  // and each file once to off-site storage, encrypted like the database backups
  if (offsiteConfigured()) {
    const pending = await db.select({ id: schema.attachments.id }).from(schema.attachments).where(isNull(schema.attachments.offsiteAt)).limit(200);
    for (const a of pending) {
      try {
        const body = await readFile(`backups/files/${a.id}`);
        if (!body) continue;
        await offsitePut(`files/${a.id}.enc`, encryptBytes(body));
        await db.update(schema.attachments).set({ offsiteAt: new Date() }).where(sql`${schema.attachments.id} = ${a.id}`);
      } catch { /* retried next night */ }
    }
  }
  // files deleted more than 30 days ago are removed for good, with their copies
  const expired = await db.select().from(schema.attachments)
    .where(and(isNotNull(schema.attachments.deletedAt), lt(schema.attachments.deletedAt, sql`now() - interval '${sql.raw(String(BIN_DAYS))} days'`)));
  if (expired.length) {
    try { await removeFiles(expired.flatMap((a) => [a.url, `backups/files/${a.id}`])); } catch { /* storage may already be gone */ }
    for (const a of expired) await db.delete(schema.attachments).where(sql`${schema.attachments.id} = ${a.id}`);
  }
  return made;
}

export async function backupStatus() {
  const [runs, daily, monthly] = await Promise.all([
    db.select().from(schema.backupRuns).orderBy(desc(schema.backupRuns.createdAt)).limit(10),
    listFiles("backups/daily/"), listFiles("backups/monthly/"),
  ]);
  const sort = (a: { pathname: string }, b: { pathname: string }) => b.pathname.localeCompare(a.pathname);
  return { runs, daily: daily.sort(sort), monthly: monthly.sort(sort) };
}
