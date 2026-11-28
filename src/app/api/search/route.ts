import { NextResponse } from "next/server";
import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { currentUser } from "@/lib/auth";

/** Treat % and _ as literal characters, not wildcards. */
const like = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

export async function GET(req: Request) {
  const me = await currentUser();
  if (!me) return NextResponse.json([], { status: 401 });
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 100);
  if (q.length < 2) return NextResponse.json([]);
  const num = /^(br-|rq-)?\d+$/i.test(q) ? Number(q.replace(/^\D+/, "")) : NaN;
  const L = like(q);
  const [t, r, p, pr] = await Promise.all([
    db.select().from(schema.tasks).where(or(ilike(schema.tasks.title, L), Number.isFinite(num) ? eq(schema.tasks.number, num) : sql`false`)).orderBy(desc(schema.tasks.updatedAt)).limit(8),
    db.select().from(schema.requests).where(or(ilike(schema.requests.title, L), Number.isFinite(num) ? eq(schema.requests.number, num) : sql`false`)).orderBy(desc(schema.requests.updatedAt)).limit(5),
    db.select({ number: schema.pages.number, title: schema.pages.title }).from(schema.pages).where(and(eq(schema.pages.archived, false), or(ilike(schema.pages.title, L), ilike(schema.pages.text, L)))).orderBy(desc(schema.pages.updatedAt)).limit(6),
    db.select({ id: schema.projects.id, name: schema.projects.name }).from(schema.projects).where(and(eq(schema.projects.archived, false), ilike(schema.projects.name, L))).limit(4),
  ]);
  return NextResponse.json([
    ...pr.map((x) => ({ kind: "project", ref: "Project", title: x.name, href: `/projects/${x.id}`, status: "" })),
    ...p.map((x) => ({ kind: "page", ref: "Page", title: x.title, href: `/pages/${x.number}`, status: "" })),
    ...t.map((x) => ({ kind: "task", ref: `BR-${x.number}`, title: x.title, href: `/tasks/${x.number}`, status: x.status })),
    ...r.map((x) => ({ kind: "request", ref: `RQ-${x.number}`, title: x.title, href: `/requests/${x.number}`, status: x.status })),
  ], { headers: { "cache-control": "no-store" } });
}
