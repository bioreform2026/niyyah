import { NextResponse } from "next/server";
import { desc, ilike, or, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { currentUser } from "@/lib/auth";

export async function GET(req: Request) {
  const me = await currentUser();
  if (!me) return NextResponse.json([], { status: 401 });
  const q = new URL(req.url).searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) return NextResponse.json([]);
  const num = Number(q.replace(/^\D+/, ""));
  const like = `%${q}%`;
  const t = await db.select().from(schema.tasks)
    .where(or(ilike(schema.tasks.title, like), Number.isFinite(num) && num > 0 ? eq(schema.tasks.number, num) : sql`false`))
    .orderBy(desc(schema.tasks.updatedAt)).limit(8);
  const r = await db.select().from(schema.requests)
    .where(or(ilike(schema.requests.title, like), Number.isFinite(num) && num > 0 ? eq(schema.requests.number, num) : sql`false`))
    .orderBy(desc(schema.requests.updatedAt)).limit(5);
  return NextResponse.json([
    ...t.map((x) => ({ kind: "task", ref: `BR-${x.number}`, title: x.title, href: `/tasks/${x.number}`, status: x.status === "doing" ? "In progress" : x.status === "done" ? "Done" : "To do" })),
    ...r.map((x) => ({ kind: "request", ref: `RQ-${x.number}`, title: x.title, href: `/requests/${x.number}`, status: x.status })),
  ]);
}
