import "server-only";
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from "node:crypto";
import { Secret, TOTP } from "otpauth";

/** Two-step sign-in with any authenticator app (Google Authenticator, Microsoft Authenticator, 1Password). */

function key() {
  const s = process.env.AUTH_SECRET ?? "dev-only-secret-change-me-in-production-32";
  return createHash("sha256").update("niyyah-mfa:" + s).digest();
}

export function sealSecret(base32: string) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([c.update(base32, "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString("base64url");
}

export function openSecret(sealed: string) {
  const raw = Buffer.from(sealed, "base64url");
  const d = createDecipheriv("aes-256-gcm", key(), raw.subarray(0, 12));
  d.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString("utf8");
}

const totp = (base32: string, label: string) =>
  new TOTP({ issuer: "Niyyah", label, algorithm: "SHA1", digits: 6, period: 30, secret: Secret.fromBase32(base32) });

export function newSecret(label: string) {
  const s = new Secret({ size: 20 });
  return { base32: s.base32, uri: totp(s.base32, label).toString() };
}

/** Returns the time step the code belongs to, or null. Callers reject steps at or before the last one used. */
export function checkCode(base32: string, code: string, label = "") {
  const clean = code.replace(/\s+/g, "");
  if (!/^\d{6}$/.test(clean)) return null;
  const delta = totp(base32, label).validate({ token: clean, window: 1 });
  if (delta === null) return null;
  return Math.floor(Date.now() / 30_000) + delta;
}

const ALPHA = "abcdefghjkmnpqrstuvwxyz23456789";
export function newRecoveryCodes(n = 8) {
  return Array.from({ length: n }, () => {
    const b = randomBytes(8);
    const s = Array.from(b, (x) => ALPHA[x % ALPHA.length]).join("");
    return `${s.slice(0, 4)}-${s.slice(4)}`;
  });
}

export const hashRecovery = (code: string) =>
  createHmac("sha256", key()).update(code.trim().toLowerCase().replace(/[^a-z0-9]/g, "")).digest("hex");
