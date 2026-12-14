import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { nudgesFor } from "@/lib/reminders";

export const dynamic = "force-dynamic";

/** Reminders for the signed-in browser or the phone app's web view. */
export async function GET() {
  const me = await currentUser();
  if (!me) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  return NextResponse.json({ nudges: await nudgesFor(me), now: new Date().toISOString() }, { headers: { "Cache-Control": "no-store" } });
}
