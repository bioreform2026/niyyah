import { SignJWT, jwtVerify } from "jose";

export const COOKIE = "niyyah_session";
const secret = () =>
  new TextEncoder().encode(process.env.AUTH_SECRET ?? "dev-only-secret-change-me-in-production-32");

export async function signSession(uid: string) {
  return new SignJWT({ uid })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(secret());
}

export async function readSession(token?: string): Promise<string | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    return typeof payload.uid === "string" ? payload.uid : null;
  } catch {
    return null;
  }
}
