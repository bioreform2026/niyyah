import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { COOKIE, readSession, signSession } from "./session";

export const currentUser = cache(async () => {
  const jar = await cookies();
  const uid = await readSession(jar.get(COOKIE)?.value);
  if (!uid) return null;
  const [u] = await db.select().from(schema.users).where(eq(schema.users.id, uid));
  return u && u.active ? u : null;
});

export async function requireUser() {
  const u = await currentUser();
  if (!u) redirect("/login");
  return u;
}

export async function startSession(uid: string) {
  const jar = await cookies();
  jar.set(COOKIE, await signSession(uid), {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 30,
  });
}

export async function endSession() {
  (await cookies()).delete(COOKIE);
}
