import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { COOKIE, readSession, signSession } from "./session";

export const currentUser = cache(async () => {
  const jar = await cookies();
  const s = await readSession(jar.get(COOKIE)?.value);
  if (!s) return null;
  const [u] = await db.select().from(schema.users).where(eq(schema.users.id, s.uid));
  // a bumped sessionVersion signs out every older session (reset, password change, deactivation)
  return u && u.active && u.sessionVersion === s.v ? u : null;
});

export async function requireUser() {
  const u = await currentUser();
  if (!u) redirect("/login");
  return u;
}

export async function startSession(uid: string, version: number) {
  const jar = await cookies();
  jar.set(COOKIE, await signSession(uid, version), {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 30,
  });
}

export async function endSession() {
  (await cookies()).delete(COOKIE);
}

export async function clientIp() {
  const h = await headers();
  return (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || null;
}

export async function audit(actorId: string | null, action: string, target?: string) {
  try {
    await db.insert(schema.auditLog).values({ actorId, action, target: target?.slice(0, 300), ip: await clientIp() });
  } catch { /* auditing never blocks the action */ }
}
