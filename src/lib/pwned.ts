import "server-only";
import { createHash } from "node:crypto";

/**
 * Checks a password against known data breaches (haveibeenpwned.com) without sending it:
 * only the first 5 characters of its SHA-1 leave the server. Fails open if the service is down.
 */
export async function breachCount(password: string): Promise<number> {
  const sha = createHash("sha1").update(password).digest("hex").toUpperCase();
  try {
    const r = await fetch(`https://api.pwnedpasswords.com/range/${sha.slice(0, 5)}`, {
      headers: { "Add-Padding": "true", "User-Agent": "Niyyah" }, signal: AbortSignal.timeout(2500), cache: "no-store",
    });
    if (!r.ok) return 0;
    const line = (await r.text()).split("\n").find((l) => l.startsWith(sha.slice(5)));
    return line ? Number(line.split(":")[1]) || 0 : 0;
  } catch {
    return 0;
  }
}

const COMMON = ["password", "bioreform", "niyyah", "qwerty", "123456", "welcome", "letmein", "admin"];

/** A reason the password is weak, or null. */
export async function passwordProblem(password: string, context: string[] = []) {
  if (password.length < 10) return "Use at least 10 characters for the password.";
  if (password.length > 200) return "That password is too long.";
  const low = password.toLowerCase();
  if (new Set(password).size < 5) return "That password repeats too few characters. Try a short sentence instead.";
  if ([...COMMON, ...context.map((c) => c.toLowerCase()).filter((c) => c.length >= 4)].some((w) => low.includes(w)) && password.length < 16)
    return "That password contains a common word or your name. Try a short sentence of 4 or more words.";
  const seen = await breachCount(password);
  if (seen > 0) return `That password has appeared in ${seen.toLocaleString("en-IN")} data breaches, so attackers try it first. Pick another.`;
  return null;
}
