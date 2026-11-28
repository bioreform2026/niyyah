import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { pushTo } from "@/lib/push";
import { materializeRoutines } from "@/lib/routines";
import { blockLabel, todayIn } from "@/lib/time";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const ORDER = ["fajr", "dhuhr", "asr", "maghrib", "isha"];

/** Runs once each morning (see vercel.json). Sends each person a one-line plan for the day. */
export async function GET(req: Request) {
  const expected = Buffer.from(`Bearer ${process.env.CRON_SECRET ?? ""}`);
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  if (!process.env.CRON_SECRET || given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  }
  const people = await db.selectDistinct({ u: schema.users }).from(schema.users)
    .innerJoin(schema.pushSubscriptions, eq(schema.pushSubscriptions.userId, schema.users.id))
    .where(eq(schema.users.active, true));

  let sent = 0;
  for (const { u } of people) {
    const today = todayIn(u.timezone);
    await materializeRoutines(u.id, today);
    const T = schema.tasks;
    const open = await db.select({ title: T.title, block: T.block, dueDate: T.dueDate, priority: T.priority }).from(T)
      .where(and(eq(T.assigneeId, u.id), sql`${T.status} <> 'done'`, sql`${T.dueDate} <= ${today}`, sql`(${T.routineId} is null or ${T.dueDate} = ${today})`));
    const [{ n: waiting }] = await db.select({ n: sql<number>`count(*)`.mapWith(Number) }).from(schema.requests)
      .where(and(eq(schema.requests.toId, u.id), eq(schema.requests.status, "open")));
    if (!open.length && !waiting) continue;

    const rank = (p: string) => ({ urgent: 0, high: 1, normal: 2, low: 3 })[p] ?? 2;
    const first = [...open].sort((a, b) => rank(a.priority) - rank(b.priority) || ORDER.indexOf(a.block ?? "isha") - ORDER.indexOf(b.block ?? "isha"))[0];
    const overdue = open.filter((t) => t.dueDate! < today).length;
    const parts = [`${open.length} task${open.length === 1 ? "" : "s"} today`];
    if (overdue) parts.push(`${overdue} overdue`);
    if (waiting) parts.push(`${waiting} request${waiting === 1 ? "" : "s"} waiting on you`);
    const lead = first ? ` First: ${first.title}${first.block ? ` (${blockLabel(u, first.block).toLowerCase()})` : ""}.` : "";
    const greet = u.faithMode ? "Sabah al-khair" : "Good morning";

    await pushTo(u.id, { title: `${greet}, ${u.name.split(" ")[0]}`, body: `${parts.join(", ")}.${lead}`, url: "/", tag: `brief-${today}` });
    sent++;
  }
  return NextResponse.json({ sent });
}
