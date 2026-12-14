import { NextResponse } from "next/server";

/** Which Android build is current, so older installs can offer the update. Set in Vercel when a new APK ships. */
export function GET() {
  const latest = Number(process.env.ANDROID_LATEST_BUILD ?? 0) || null;
  const url = process.env.ANDROID_APK_URL && /^https:\/\//.test(process.env.ANDROID_APK_URL) ? process.env.ANDROID_APK_URL : null;
  return NextResponse.json({ latest, url }, { headers: { "Cache-Control": "public, max-age=600" } });
}
