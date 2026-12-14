import { NextResponse } from "next/server";
import { deviceUser } from "@/lib/auth";
import { inboxSince, nudgesFor } from "@/lib/reminders";

export const dynamic = "force-dynamic";

/**
 * The phone app's background check (every ~15 minutes, even when the app is closed).
 * Auth is a revocable device token, never the browser cookie.
 */
export async function GET(req: Request) {
  const me = await deviceUser(req);
  if (!me) return NextResponse.json({ error: "Device not recognised" }, { status: 401 });
  const sinceParam = new URL(req.url).searchParams.get("since");
  const since = sinceParam && !Number.isNaN(Date.parse(sinceParam)) ? new Date(Math.max(Date.parse(sinceParam), Date.now() - 86400_000)) : new Date(Date.now() - 15 * 60_000);
  const [nudges, inbox] = await Promise.all([nudgesFor(me), inboxSince(me.id, since)]);
  return NextResponse.json({ nudges, inbox, now: new Date().toISOString() }, { headers: { "Cache-Control": "no-store" } });
}
