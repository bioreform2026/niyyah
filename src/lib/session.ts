import { SignJWT, jwtVerify } from "jose";

const prod = process.env.NODE_ENV === "production";
/** __Host- cookies must be Secure, path=/ and have no Domain, so no subdomain can set or read them. */
export const COOKIE = prod ? "__Host-niyyah" : "niyyah_session";

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) {
    if (prod) throw new Error("AUTH_SECRET must be set to at least 32 characters");
    return new TextEncoder().encode("dev-only-secret-change-me-in-production-32");
  }
  return new TextEncoder().encode(s);
}

export async function signSession(uid: string, version: number) {
  return new SignJWT({ uid, v: version })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(secret());
}

export async function readSession(token?: string): Promise<{ uid: string; v: number } | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    return typeof payload.uid === "string" ? { uid: payload.uid, v: Number(payload.v ?? 0) } : null;
  } catch {
    return null;
  }
}
