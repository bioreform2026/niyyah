import { currentUser, audit } from "@/lib/auth";
import { readFile } from "@/lib/store";
import { decryptToGzip } from "@/lib/backup-format";

/** Admins can download a backup as plain .json.gz, to keep a copy somewhere else (e.g. Google Drive). */
export async function GET(req: Request) {
  const me = await currentUser();
  if (!me || me.role !== "admin") return new Response("Admins only", { status: 403 });
  const p = new URL(req.url).searchParams.get("path") ?? "";
  if (!/^backups\/(daily|monthly)\/[\w-]+\.nyb$/.test(p)) return new Response("Not found", { status: 404 });
  const file = await readFile(p);
  if (!file) return new Response("Not found", { status: 404 });
  await audit(me.id, "backup.downloaded", p);
  const name = p.split("/").pop()!.replace(/\.nyb$/, ".json.gz");
  return new Response(decryptToGzip(file), {
    headers: { "content-type": "application/gzip", "content-disposition": `attachment; filename="niyyah-${name}"`, "cache-control": "no-store" },
  });
}
