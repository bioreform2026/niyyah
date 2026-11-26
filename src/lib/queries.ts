import "server-only";
import { and, asc, desc, eq, gte, inArray, isNull, or, sql, count } from "drizzle-orm";
import { db, schema } from "@/db";
import type { User } from "@/db/schema";
import { addDays, quarterOf, todayIn, PRAYERS } from "./time";
import type { TaskTally } from "./okr";
import { materializeRoutines } from "./routines";

const { users, tasks, requests, notifications, salahLogs, dayLogs, objectives, keyResults, comments } = schema;

export type Member = Pick<User, "id" | "name" | "email" | "title" | "color" | "role" | "faithMode" | "city" | "active">;

export async function getTeam(includeInactive = false): Promise<Member[]> {
  const rows = await db.select({
    id: users.id, name: users.name, email: users.email, title: users.title, color: users.color, role: users.role, faithMode: users.faithMode, city: users.city, active: users.active,
  }).from(users).orderBy(asc(users.createdAt));
  return includeInactive ? rows : rows.filter((u) => u.active);
}

export async function getKrOptions() {
  const rows = await db.select({ id: keyResults.id, title: keyResults.title, objective: objectives.title, quarter: objectives.quarter })
    .from(keyResults).innerJoin(objectives, eq(keyResults.objectiveId, objectives.id))
    .where(eq(objectives.archived, false)).orderBy(desc(objectives.quarter), asc(keyResults.createdAt));
  return rows;
}
export type KrOption = Awaited<ReturnType<typeof getKrOptions>>[number];

export async function unreadCount(userId: string) {
  const [{ n }] = await db.select({ n: count() }).from(notifications).where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
  return n;
}

export async function openRequestCount(userId: string) {
  const [{ n }] = await db.select({ n: count() }).from(requests).where(and(eq(requests.toId, userId), eq(requests.status, "open")));
  return n;
}

export async function getToday(me: User) {
  const today = todayIn(me.timezone);
  await materializeRoutines(me.id, today);
  const myTasks = await db.select().from(tasks).where(and(
    eq(tasks.assigneeId, me.id),
    or(
      and(sql`${tasks.status} <> 'done'`, sql`(${tasks.routineId} is null or ${tasks.dueDate} >= ${today})`, or(sql`${tasks.dueDate} <= ${today}`, eq(tasks.status, "doing"), and(isNull(tasks.dueDate), sql`${tasks.block} is not null`))),
      gte(tasks.completedAt, sql`now() - interval '18 hours'`),
    ),
  )).orderBy(asc(tasks.createdAt));

  const waitingOnMe = await db.select().from(requests).where(and(eq(requests.toId, me.id), eq(requests.status, "open"))).orderBy(desc(requests.createdAt)).limit(6);
  const answeredForMe = await db.select().from(requests).where(and(eq(requests.fromId, me.id), eq(requests.status, "answered"))).orderBy(desc(requests.updatedAt)).limit(4);

  let salah: { date: string; prayer: string; status: string }[] = [];
  if (me.faithMode) {
    salah = await db.select({ date: salahLogs.date, prayer: salahLogs.prayer, status: salahLogs.status }).from(salahLogs)
      .where(and(eq(salahLogs.userId, me.id), gte(salahLogs.date, addDays(today, -60))));
  }
  const [closed] = await db.select().from(dayLogs).where(and(eq(dayLogs.userId, me.id), eq(dayLogs.date, today)));
  const closedDays = await db.select({ date: dayLogs.date }).from(dayLogs).where(and(eq(dayLogs.userId, me.id), gte(dayLogs.date, addDays(today, -60))));

  return { today, myTasks, waitingOnMe, answeredForMe, salah, closed: closed ?? null, closedDays: closedDays.map((d) => d.date) };
}

/** Consecutive days with all five prayers logged, counting back from today (or yesterday if today is still in progress). */
export function salahStreak(logs: { date: string }[], today: string) {
  const per = new Map<string, number>();
  for (const l of logs) per.set(l.date, (per.get(l.date) ?? 0) + 1);
  let d = (per.get(today) ?? 0) >= 5 ? today : addDays(today, -1);
  let n = 0;
  while ((per.get(d) ?? 0) >= 5) { n++; d = addDays(d, -1); }
  return n;
}

export function dayStreak(dates: string[], today: string) {
  const s = new Set(dates);
  let d = s.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (s.has(d)) { n++; d = addDays(d, -1); }
  return n;
}

export async function taskTallies(krIds: string[]): Promise<Map<string, TaskTally>> {
  const m = new Map<string, TaskTally>();
  if (!krIds.length) return m;
  const rows = await db.select({ kr: tasks.keyResultId, status: tasks.status, n: count() }).from(tasks)
    .where(inArray(tasks.keyResultId, krIds)).groupBy(tasks.keyResultId, tasks.status);
  for (const r of rows) {
    if (!r.kr) continue;
    const t = m.get(r.kr) ?? { total: 0, done: 0 };
    t.total += r.n;
    if (r.status === "done") t.done += r.n;
    m.set(r.kr, t);
  }
  return m;
}

export async function getOkrs(quarter: string) {
  const objs = await db.select().from(objectives).where(and(eq(objectives.quarter, quarter), eq(objectives.archived, false))).orderBy(asc(objectives.createdAt));
  const krs = objs.length ? await db.select().from(keyResults).where(inArray(keyResults.objectiveId, objs.map((o) => o.id))).orderBy(asc(keyResults.createdAt)) : [];
  const tallies = await taskTallies(krs.map((k) => k.id));
  const linked = krs.length ? await db.select().from(tasks).where(inArray(tasks.keyResultId, krs.map((k) => k.id))).orderBy(asc(tasks.status), desc(tasks.createdAt)) : [];
  return { objs, krs, tallies, linked };
}

export async function getQuarters(me: User) {
  const rows = await db.selectDistinct({ q: objectives.quarter }).from(objectives);
  const set = new Set(rows.map((r) => r.q));
  const cur = quarterOf(todayIn(me.timezone));
  set.add(cur);
  return { current: cur, all: [...set].sort().reverse() };
}

export async function getComments(parentType: "task" | "request", parentId: string) {
  return db.select().from(comments).where(and(eq(comments.parentType, parentType), eq(comments.parentId, parentId))).orderBy(asc(comments.createdAt));
}

export { PRAYERS };

export async function checklistCounts(taskIds: string[]) {
  const m = new Map<string, { done: number; total: number }>();
  if (!taskIds.length) return m;
  const rows = await db.select({
    id: schema.checklistItems.taskId,
    total: count(),
    done: sql<number>`count(*) filter (where ${schema.checklistItems.done})`.mapWith(Number),
  }).from(schema.checklistItems).where(inArray(schema.checklistItems.taskId, taskIds)).groupBy(schema.checklistItems.taskId);
  for (const r of rows) m.set(r.id, { done: r.done, total: r.total });
  return m;
}
