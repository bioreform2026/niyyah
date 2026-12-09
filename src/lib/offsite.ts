import "server-only";
import { AwsClient } from "aws4fetch";

/**
 * Off-site copies in Cloudflare R2 (S3-compatible), a different provider from Vercel and Neon.
 * The bucket has a lock rule, so nothing written here can be deleted or overwritten for 90 days,
 * even with this app's own key.
 */
function client() {
  const { R2_ACCOUNT_ID: account, R2_ACCESS_KEY_ID: id, R2_SECRET_ACCESS_KEY: secret, R2_BUCKET: bucket } = process.env;
  if (!account || !id || !secret || !bucket) return null;
  if (!/^[a-f0-9]{32}$/.test(account) || !/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket)) throw new Error("R2 settings look wrong");
  const base = process.env.R2_ENDPOINT ?? `https://${account}.r2.cloudflarestorage.com`; // R2_ENDPOINT only for local tests
  return { aws: new AwsClient({ accessKeyId: id, secretAccessKey: secret, service: "s3", region: "auto" }), url: (key: string) => `${base}/${bucket}/${key.split("/").map(encodeURIComponent).join("/")}` };
}

export const offsiteConfigured = () => !!(process.env.R2_ACCOUNT_ID && process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY && process.env.R2_BUCKET);

/** Upload, then read back the stored size to prove the copy landed whole. */
export async function offsitePut(key: string, body: Buffer | Uint8Array, contentType = "application/octet-stream") {
  const c = client();
  if (!c) return "off" as const;
  const put = await c.aws.fetch(c.url(key), { method: "PUT", body: new Uint8Array(body), headers: { "content-type": contentType, "content-length": String(body.length) } });
  if (!put.ok) throw new Error(`R2 upload failed (${put.status}) ${(await put.text()).slice(0, 200)}`);
  const head = await c.aws.fetch(c.url(key), { method: "HEAD" });
  if (!head.ok || Number(head.headers.get("content-length")) !== body.length) throw new Error(`R2 copy didn't verify (${head.status})`);
  return "ok" as const;
}

export async function offsiteExists(key: string) {
  const c = client();
  if (!c) return false;
  return (await c.aws.fetch(c.url(key), { method: "HEAD" })).ok;
}
