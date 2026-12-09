import "server-only";
import { promises as fs } from "node:fs";
import path from "node:path";
import { copy, del, get, list, put } from "@vercel/blob";

/**
 * Where backups live. On Vercel: the private Blob store. Locally (no token): a .backups folder,
 * so the whole backup and restore path can be tested without touching production storage.
 */
export type StoredFile = { pathname: string; size: number; uploadedAt: Date };
const LOCAL = path.join(process.cwd(), ".backups");
const useBlob = () => !!process.env.BLOB_READ_WRITE_TOKEN;

export async function putFile(pathname: string, body: Buffer) {
  if (useBlob()) {
    await put(pathname, body, { access: "private", addRandomSuffix: false, allowOverwrite: true, contentType: "application/octet-stream" });
    return;
  }
  const full = path.join(LOCAL, pathname);
  await fs.mkdir(path.dirname(full), { recursive: true });
  await fs.writeFile(full, body);
}

export async function listFiles(prefix: string): Promise<StoredFile[]> {
  if (useBlob()) {
    const out: StoredFile[] = [];
    let cursor: string | undefined;
    do {
      const r = await list({ prefix, cursor, limit: 1000 });
      out.push(...r.blobs.map((b) => ({ pathname: b.pathname, size: b.size, uploadedAt: new Date(b.uploadedAt) })));
      cursor = r.hasMore ? r.cursor : undefined;
    } while (cursor);
    return out;
  }
  const dir = path.join(LOCAL, prefix);
  try {
    const names = await fs.readdir(dir, { recursive: true });
    const files = await Promise.all(names.map(async (n) => {
      const st = await fs.stat(path.join(dir, String(n)));
      return st.isFile() ? { pathname: path.posix.join(prefix, String(n)), size: st.size, uploadedAt: st.mtime } : null;
    }));
    return files.filter(Boolean) as StoredFile[];
  } catch { return []; }
}

export async function readFile(pathname: string): Promise<Buffer | null> {
  if (useBlob()) {
    const r = await get(pathname, { access: "private", useCache: false });
    if (!r) return null;
    return Buffer.from(await new Response(r.stream).arrayBuffer());
  }
  try { return await fs.readFile(path.join(LOCAL, pathname)); } catch { return null; }
}

export async function removeFiles(pathnames: string[]) {
  if (!pathnames.length) return;
  if (useBlob()) { await del(pathnames); return; }
  await Promise.all(pathnames.map((p) => fs.rm(path.join(LOCAL, p), { force: true })));
}

/** Copy an attachment into the backup area (Blob only; local dev has no attachments). */
export async function copyFile(fromUrl: string, toPathname: string) {
  if (!useBlob()) return false;
  await copy(fromUrl, toPathname, { access: "private", addRandomSuffix: false, allowOverwrite: true });
  return true;
}
