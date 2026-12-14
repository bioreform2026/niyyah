/**
 * Restore a Niyyah backup into a database.
 *
 *   BACKUP_KEY=... npx tsx scripts/restore.ts <backup.nyb | backup.json.gz> --to <DATABASE_URL> [--wipe]
 *
 * Safe by default: it applies migrations, then refuses to touch a database that already has
 * users unless --wipe is given. Restoring into a fresh Neon branch first is the recommended path.
 */
import { readFileSync } from "node:fs";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { sql } from "drizzle-orm";
import { TABLES, decode } from "../src/lib/backup-format";

async function main() {
  const args = process.argv.slice(2);
  const file = args[0];
  const to = args[args.indexOf("--to") + 1];
  const wipe = args.includes("--wipe");
  if (!file || !args.includes("--to") || !to) {
    console.error("Usage: tsx scripts/restore.ts <backup file> --to <DATABASE_URL> [--wipe]");
    process.exit(1);
  }

  let doc;
  try { doc = decode(readFileSync(file)); }
  catch (e) {
    const m = e instanceof Error ? e.message : String(e);
    throw new Error(/authenticate/.test(m) ? "This file is damaged, or BACKUP_KEY is not the key it was made with." : m);
  }
  console.log(`Backup from ${doc.createdAt}`);

  const client = postgres(to, { max: 1, prepare: false, onnotice: () => {} });
  const db = drizzle(client);
  await migrate(db, { migrationsFolder: "./drizzle" });

  const [{ n }] = await client`select count(*)::int as n from users`;
  if (n > 0 && !wipe) {
    console.error(`The target database already has ${n} users. Re-run with --wipe to replace everything in it.`);
    await client.end();
    process.exit(2);
  }

  await db.transaction(async (tx) => {
    if (wipe) {
      const names = TABLES.map(([name]) => `"${name}"`).join(", ");
      await tx.execute(sql.raw(`TRUNCATE ${names} CASCADE`));
    }
    for (const [name] of TABLES) {
      let rows = doc.tables[name] ?? [];
      // sub-tasks point at their parent in the same table: parents go in first
      if (name === "tasks") rows = [...rows].sort((a, b) => Number(!!(a as { parent_id?: string }).parent_id) - Number(!!(b as { parent_id?: string }).parent_id));
      // json_populate_recordset maps each JSON object back onto the table's own columns and types
      // only the columns the backup has: columns added since then take their defaults
      for (let i = 0; i < rows.length; i += 500) {
        const chunk = rows.slice(i, i + 500);
        const cols = [...new Set(chunk.flatMap((r) => Object.keys(r as object)))];
        const list = sql.join(cols.map((c) => sql.identifier(c)), sql`, `);
        await tx.execute(sql`INSERT INTO ${sql.identifier(name)} (${list}) SELECT ${list} FROM json_populate_recordset(NULL::${sql.identifier(name)}, ${JSON.stringify(chunk)}::json)`);
      }
      console.log(`  ${name.padEnd(20)} ${rows.length}`);
    }
    // keep BR-/RQ-/page numbers counting up from where the backup left off
    for (const t of ["tasks", "requests", "pages"]) {
      await tx.execute(sql.raw(`SELECT setval(pg_get_serial_sequence('${t}', 'number'), GREATEST((SELECT max(number) FROM ${t}), 1))`));
    }
  });
  console.log("Restore complete.");
  await client.end();
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
