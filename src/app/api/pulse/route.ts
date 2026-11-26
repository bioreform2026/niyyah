import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { currentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** A cheap fingerprint of "has anything changed?" so open screens refresh only when needed. */
export async function GET() {
  const me = await currentUser();
  if (!me) return NextResponse.json({ v: null }, { status: 401 });
  const [row] = await db.select({
    v: sql<string>`concat_ws('|',
      (select max(updated_at) from ${schema.tasks}),
      (select count(*) from ${schema.tasks}),
      (select max(updated_at) from ${schema.requests}),
      (select max(created_at) from ${schema.comments}),
      (select count(*) from ${schema.comments}),
      (select max(created_at) from ${schema.krCheckins}),
      (select count(*) from ${schema.checklistItems} where done),
      (select count(*) from ${schema.notifications} where user_id = ${me.id} and read_at is null))`,
  }).from(schema.users).limit(1);
  return NextResponse.json({ v: row?.v ?? null }, { headers: { "cache-control": "no-store" } });
}
