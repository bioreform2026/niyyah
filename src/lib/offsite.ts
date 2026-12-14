import "server-only";
import { createHash } from "node:crypto";
import { AwsClient } from "aws4fetch";

/**
 * Off-site copies in S3-compatible storage at a different company from Vercel and Neon
 * (Backblaze B2 by default). The bucket has Object Lock with a default retention, so nothing
 * written here can be deleted or overwritten for 90 days, even with this app's own key.
 *
 * OFFSITE_ENDPOINT  e.g. https://s3.us-west-004.backblazeb2.com (the bucket's S3 endpoint)
 * OFFSITE_BUCKET    e.g. niyyah-backups
 * OFFSITE_KEY_ID    application key ID
 * OFFSITE_SECRET    application key
 */
function settings() {
  const { OFFSITE_ENDPOINT: endpoint, OFFSITE_KEY_ID: id, OFFSITE_SECRET: secret, OFFSITE_BUCKET: bucket } = process.env;
  if (!endpoint || !id || !secret || !bucket) return null;
  let u: URL;
  try { u = new URL(endpoint); } catch { throw new Error("Off-site endpoint is not a valid URL"); }
  const local = u.hostname === "localhost" || u.hostname === "127.0.0.1";
  if ((u.protocol !== "https:" && !local) || !/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(bucket)) throw new Error("Off-site settings look wrong");
  // s3.<region>.backblazeb2.com, s3.<region>.amazonaws.com; R2 and others use "auto"
  const region = u.hostname.match(/^s3[.-]([a-z0-9-]+)\.(?:backblazeb2|amazonaws)\.com$/)?.[1] ?? process.env.OFFSITE_REGION ?? "auto";
  return { base: u.origin, bucket, aws: new AwsClient({ accessKeyId: id, secretAccessKey: secret, service: "s3", region }) };
}

function client() {
  const s = settings();
  if (!s) return null;
  return { aws: s.aws, url: (key: string) => `${s.base}/${s.bucket}/${key.split("/").map(encodeURIComponent).join("/")}` };
}

export const offsiteConfigured = () =>
  !!(process.env.OFFSITE_ENDPOINT && process.env.OFFSITE_KEY_ID && process.env.OFFSITE_SECRET && process.env.OFFSITE_BUCKET);

/** Human name of the provider, for the Settings panel. */
export function offsiteName() {
  const host = (() => { try { return new URL(process.env.OFFSITE_ENDPOINT ?? "").hostname; } catch { return ""; } })();
  if (host.endsWith("backblazeb2.com")) return "Backblaze B2";
  if (host.endsWith("r2.cloudflarestorage.com")) return "Cloudflare R2";
  if (host.endsWith("amazonaws.com")) return "Amazon S3";
  return "off-site storage";
}

/** Upload with an MD5 the provider checks on arrival, then read back the stored size. */
export async function offsitePut(key: string, body: Buffer | Uint8Array, contentType = "application/octet-stream") {
  const c = client();
  if (!c) return "off" as const;
  const bytes = new Uint8Array(body);
  const md5 = createHash("md5").update(bytes).digest("base64");
  const put = await c.aws.fetch(c.url(key), {
    method: "PUT",
    body: bytes,
    headers: { "content-type": contentType, "content-length": String(bytes.length), "content-md5": md5 },
  });
  if (!put.ok) throw new Error(`Off-site upload failed (${put.status}) ${(await put.text()).slice(0, 200)}`);
  const head = await c.aws.fetch(c.url(key), { method: "HEAD" });
  if (!head.ok || Number(head.headers.get("content-length")) !== bytes.length) throw new Error(`Off-site copy didn't verify (${head.status})`);
  return "ok" as const;
}

export async function offsiteExists(key: string) {
  const c = client();
  if (!c) return false;
  return (await c.aws.fetch(c.url(key), { method: "HEAD" })).ok;
}
