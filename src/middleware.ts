import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, readSession } from "@/lib/session";

const PUBLIC = ["/login", "/setup", "/api/cron"];

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLIC.some((p) => pathname.startsWith(p))) return NextResponse.next();
  const uid = await readSession(req.cookies.get(COOKIE)?.value);
  if (!uid) return NextResponse.redirect(new URL("/login", req.url));
  return NextResponse.next();
}

export const config = { matcher: ["/((?!_next|favicon|icon|manifest\\.webmanifest|sw\\.js|.*\\.(?:png|svg|ico|woff2?)).*)"] };
