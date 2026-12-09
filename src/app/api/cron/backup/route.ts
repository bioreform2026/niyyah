import { NextResponse } from "next/server";
import { cronAllowed } from "@/lib/cron";
import { runBackup } from "@/lib/backup";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Nightly at 3:00 am IST (see vercel.json). */
export async function GET(req: Request) {
  if (!cronAllowed(req)) return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  const r = await runBackup("nightly");
  return NextResponse.json(r, { status: r.ok ? 200 : 500 });
}
