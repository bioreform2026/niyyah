import "server-only";
import { createHash } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { cache } from "react";
import { and, eq, isNull, ne, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { COOKIE, readSession, signSession } from "./session";

const IDLE_DAYS = 14; // a device unused this long must sign in again

const sessionRow = cache(async () => {
  const jar = await cookies();
  const s = await readSession(jar.get(COOKIE)?.value);
  if (!s) return null;
  const [row] = await db.select({ u: schema.users, sess: schema.sessions }).from(schema.users)
    .innerJoin(schema.sessions, eq(schema.sessions.userId, schema.users.id))
    .where(and(eq(schema.users.id, s.uid), eq(schema.sessions.id, s.sid), isNull(schema.sessions.revokedAt)));
  if (!row) return null;
  const { u, sess } = row;
  // a bumped sessionVersion signs out every older session (reset, password change, deactivation)
  if (!u.active || u.sessionVersion !== s.v) return null;
  if (Date.now() - sess.lastSeenAt.getTime() > IDLE_DAYS * 86400_000) return null;
  if (Date.now() - sess.lastSeenAt.getTime() > 10 * 60_000) {
    try { after(() => db.update(schema.sessions).set({ lastSeenAt: new Date() }).where(eq(schema.sessions.id, sess.id))); } catch { /* outside a request */ }
  }
  return { user: u, session: sess };
});

export const currentUser = cache(async () => (await sessionRow())?.user ?? null);
export const currentSessionId = cache(async () => (await sessionRow())?.session.id ?? null);

export async function requireUser() {
  const u = await currentUser();
  if (!u) redirect("/login");
  return u;
}

export async function clientIp() {
  const h = await headers();
  return (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || null;
}

/** Creates a session row for this browser and sets the cookie. */
export async function startSession(uid: string, version: number) {
  const h = await headers();
  const [s] = await db.insert(schema.sessions).values({
    userId: uid, kind: "web", userAgent: (h.get("user-agent") ?? "").slice(0, 300), ip: await clientIp(),
  }).returning({ id: schema.sessions.id });
  const jar = await cookies();
  jar.set(COOKIE, await signSession(uid, version, s.id), {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 30,
  });
  return s.id;
}

export async function endSession() {
  const sid = await currentSessionId();
  if (sid) await db.update(schema.sessions).set({ revokedAt: new Date() }).where(eq(schema.sessions.id, sid));
  (await cookies()).delete(COOKIE);
}

/** Revokes every session of a person except, optionally, one. */
export async function revokeSessions(userId: string, keep?: string | null) {
  await db.update(schema.sessions).set({ revokedAt: new Date() })
    .where(and(eq(schema.sessions.userId, userId), isNull(schema.sessions.revokedAt), keep ? ne(schema.sessions.id, keep) : sql`true`));
}

export const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");

/** Phone app background sync: a long random token, stored only as a hash. */
export async function deviceUser(req: Request) {
  const auth = req.headers.get("authorization") ?? "";
  const m = /^Bearer ([A-Za-z0-9_-]{40,100})$/.exec(auth);
  if (!m) return null;
  const [row] = await db.select({ u: schema.users, sess: schema.sessions }).from(schema.sessions)
    .innerJoin(schema.users, eq(schema.sessions.userId, schema.users.id))
    .where(and(eq(schema.sessions.tokenHash, hashToken(m[1])), eq(schema.sessions.kind, "device"), isNull(schema.sessions.revokedAt)));
  if (!row || !row.u.active) return null;
  if (Date.now() - row.sess.lastSeenAt.getTime() > 60 * 86400_000) return null;
  await db.update(schema.sessions).set({ lastSeenAt: new Date() }).where(eq(schema.sessions.id, row.sess.id));
  return row.u;
}

export async function audit(actorId: string | null, action: string, target?: string) {
  try {
    await db.insert(schema.auditLog).values({ actorId, action, target: target?.slice(0, 300), ip: await clientIp() });
  } catch { /* auditing never blocks the action */ }
}
