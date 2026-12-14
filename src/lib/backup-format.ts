/**
 * Backup file format, shared by the app (writing) and scripts/restore.ts (reading).
 * File = "NYB1" + 12-byte IV + 16-byte GCM tag + AES-256-GCM(gzip(JSON)).
 */
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { gzipSync, gunzipSync } from "node:zlib";
import * as s from "../db/schema";

/** Rows are stored exactly as Postgres renders them to JSON (snake_case, full timestamp precision).
 * Parents before children, so a restore never inserts a row before what it points to. */
export const TABLES = [
  ["users", s.users], ["projects", s.projects], ["objectives", s.objectives], ["key_results", s.keyResults],
  ["kr_checkins", s.krCheckins], ["routines", s.routines], ["tasks", s.tasks], ["checklist_items", s.checklistItems],
  ["requests", s.requests], ["comments", s.comments], ["notifications", s.notifications], ["salah_logs", s.salahLogs],
  ["day_logs", s.dayLogs], ["pages", s.pages], ["page_versions", s.pageVersions], ["attachments", s.attachments],
  ["task_events", s.taskEvents], ["audit_log", s.auditLog], ["push_subscriptions", s.pushSubscriptions], ["app_settings", s.appSettings],
] as const;

export type BackupDoc = { format: "niyyah-backup"; version: 2; createdAt: string; tables: Record<string, Record<string, unknown>[]> };

const MAGIC = Buffer.from("NYB1");

function key() {
  const k = process.env.BACKUP_KEY;
  if (!k) throw new Error("BACKUP_KEY is not set");
  const buf = Buffer.from(k, "base64");
  if (buf.length !== 32) throw new Error("BACKUP_KEY must be 32 bytes, base64-encoded");
  return buf;
}

export function encode(doc: BackupDoc) {
  return encryptBytes(gzipSync(Buffer.from(JSON.stringify(doc)), { level: 9 }));
}

/** Same envelope for any bytes (used for off-site copies of attached files). */
export function encryptBytes(plain: Buffer) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([c.update(plain), c.final()]);
  return Buffer.concat([MAGIC, iv, c.getAuthTag(), body]);
}

/** Accepts an encrypted .nyb file, or the decrypted .json.gz an admin downloaded. */
export function decode(file: Buffer): BackupDoc {
  let gz: Buffer;
  if (file.subarray(0, 4).equals(MAGIC)) {
    const d = createDecipheriv("aes-256-gcm", key(), file.subarray(4, 16));
    d.setAuthTag(file.subarray(16, 32)); // tampered or wrong key fails here
    gz = Buffer.concat([d.update(file.subarray(32)), d.final()]);
  } else gz = file;
  const doc = JSON.parse(gunzipSync(gz).toString("utf8"));
  if (doc?.format !== "niyyah-backup") throw new Error("Not a Niyyah backup file");
  if (doc.version !== 2) throw new Error(`Unsupported backup version ${doc.version}`);
  return doc;
}

export function decryptToGzip(file: Buffer) {
  const d = createDecipheriv("aes-256-gcm", key(), file.subarray(4, 16));
  d.setAuthTag(file.subarray(16, 32));
  return Buffer.concat([d.update(file.subarray(32)), d.final()]);
}
