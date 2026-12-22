import "server-only";
import { currentUser } from "./auth";
import { cache } from "react";
import { and, asc, desc, eq, gte, inArray, isNull, or, sql, count } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import { db, schema } from "@/db";
import type { User } from "@/db/schema";
import { addDays, quarterOf, todayIn, PRAYERS } from "./time";
import type { TaskTally } from "./okr";
import { materializeRoutines } from "./routines";

const { users, tasks, requests, notifications, salahLogs, dayLogs, objectives, keyResults, comments } = schema;

export type Member = Pick<User, "id" | "name" | "email" | "title" | "color" | "role" | "faithMode" | "city" | "active">;

const teamRows = cache(async () => db.select({
    id: users.id, name: users.name, email: users.email, title: users.title, color: users.color, role: users.role, faithMode: users.faithMode, city: users.city, active: users.active,
  }).from(users).orderBy(asc(users.createdAt)));

export async function getTeam(includeInactive = false): Promise<Member[]> {
  const rows = await teamRows();
  return includeInactive ? rows : rows.filter((u) => u.active);
}

/** Key results a task can be linked to: the team's, plus this person's own personal ones. */
export const getKrOptions = cache(async () => {
  const me = await currentUser();
  const mine = me ? or(eq(objectives.scope, "team"), eq(objectives.ownerId, me.id)) : eq(objectives.scope, "team");
  const rows = await db.select({ id: keyResults.id, title: keyResults.title, objective: objectives.title, quarter: objectives.quarter, personal: sql<boolean>`${objectives.scope} = 'personal'` })
    .from(keyResults).innerJoin(objectives, eq(keyResults.objectiveId, objectives.id))
    .where(and(eq(objectives.archived, false), mine)).orderBy(desc(objectives.quarter), asc(keyResults.createdAt));
  return rows;
});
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
  const [myTasks, waitingOnMe, answeredForMe, salah, closedRows, closedDays] = await Promise.all([
    db.select().from(tasks).where(and(
      eq(tasks.assigneeId, me.id),
      or(
        and(sql`${tasks.status} <> 'done'`, sql`(${tasks.routineId} is null or ${tasks.dueDate} >= ${today})`, or(sql`${tasks.dueDate} <= ${today}`, eq(tasks.status, "doing"), and(isNull(tasks.dueDate), sql`${tasks.block} is not null`))),
        gte(tasks.completedAt, sql`now() - interval '18 hours'`),
      ),
    )).orderBy(sql`${tasks.rank} asc nulls last`, asc(tasks.createdAt)), // the order they dragged things into, then oldest first
    db.select().from(requests).where(and(eq(requests.toId, me.id), eq(requests.status, "open"))).orderBy(desc(requests.createdAt)).limit(6),
    db.select().from(requests).where(and(eq(requests.fromId, me.id), eq(requests.status, "answered"))).orderBy(desc(requests.updatedAt)).limit(4),
    me.faithMode
      ? db.select({ date: salahLogs.date, prayer: salahLogs.prayer, status: salahLogs.status }).from(salahLogs).where(and(eq(salahLogs.userId, me.id), gte(salahLogs.date, addDays(today, -60))))
      : Promise.resolve([] as { date: string; prayer: string; status: string }[]),
    db.select().from(dayLogs).where(and(eq(dayLogs.userId, me.id), eq(dayLogs.date, today))),
    db.select({ date: dayLogs.date }).from(dayLogs).where(and(eq(dayLogs.userId, me.id), gte(dayLogs.date, addDays(today, -60)))),
  ]);
  return { today, myTasks, waitingOnMe, answeredForMe, salah, closed: closedRows[0] ?? null, closedDays: closedDays.map((d) => d.date) };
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
  const rows = await db.select({ id: tasks.id, kr: tasks.keyResultId, status: tasks.status, hours: tasks.hours }).from(tasks).where(inArray(tasks.keyResultId, krIds));
  const subs = await subtaskCounts(rows.map((r) => r.id));
  for (const r of rows) {
    if (!r.kr) continue;
    const t = m.get(r.kr) ?? { total: 0, done: 0, weighted: 0, hours: 0 };
    t.total += 1;
    const s = subs.get(r.id);
    t.hours! += r.hours + (s?.hours ?? 0);
    if (r.status === "done") { t.done += 1; t.weighted! += 1; }
    else if (s && s.total) t.weighted! += s.done / s.total; // a task half-way through its sub-tasks counts half
    m.set(r.kr, t);
  }
  return m;
}

export async function subtaskCounts(taskIds: string[]) {
  const m = new Map<string, { done: number; total: number; hours: number }>();
  if (!taskIds.length) return m;
  const rows = await db.select({
    id: tasks.parentId, total: count(),
    done: sql<number>`count(*) filter (where ${tasks.status} = 'done')`.mapWith(Number),
    hours: sql<number>`coalesce(sum(${tasks.hours}), 0)`.mapWith(Number),
  }).from(tasks).where(inArray(tasks.parentId, taskIds)).groupBy(tasks.parentId);
  for (const r of rows) if (r.id) m.set(r.id, { done: r.done, total: r.total, hours: r.hours });
  return m;
}

export async function getOkrs(quarter: string, scope: SQL) {
  const live = and(eq(objectives.quarter, quarter), eq(objectives.archived, false), scope);
  const [objs, krRows] = await Promise.all([
    db.select().from(objectives).where(live).orderBy(asc(objectives.createdAt)),
    db.select({ kr: keyResults }).from(keyResults).innerJoin(objectives, eq(keyResults.objectiveId, objectives.id)).where(live).orderBy(asc(keyResults.createdAt)),
  ]);
  const krs = krRows.map((r) => r.kr);
  const ids = krs.map((k) => k.id);
  const [tallies, linked, checkins] = await Promise.all([
    taskTallies(ids),
    ids.length ? db.select().from(tasks).where(inArray(tasks.keyResultId, ids)).orderBy(asc(tasks.status), desc(tasks.createdAt)) : Promise.resolve([]),
    ids.length ? db.select().from(schema.krCheckins).where(inArray(schema.krCheckins.keyResultId, ids)).orderBy(desc(schema.krCheckins.createdAt)).limit(400) : Promise.resolve([]),
  ]);
  return { objs, krs, tallies, linked, checkins };
}

export async function getQuarters(me: User) {
  const rows = await db.selectDistinct({ q: objectives.quarter }).from(objectives);
  const set = new Set(rows.map((r) => r.q));
  const cur = quarterOf(todayIn(me.timezone));
  // earlier quarters can be filled in after the fact; the next two can be planned ahead
  const [y, q] = cur.split("-Q").map(Number);
  for (let i = -4; i <= 2; i++) { const n = (y * 4 + q - 1) + i; set.add(`${Math.floor(n / 4)}-Q${(n % 4) + 1}`); }
  return { current: cur, all: [...set].sort().reverse() };
}

export async function getComments(parentType: "task" | "request" | "page", parentId: string) {
  return db.select().from(comments).where(and(eq(comments.parentType, parentType), eq(comments.parentId, parentId))).orderBy(asc(comments.createdAt));
}

export { PRAYERS };

/** Steps under each task: its sub-tasks plus its checklist items. */
export async function checklistCounts(taskIds: string[]) {
  const m = new Map<string, { done: number; total: number }>();
  if (!taskIds.length) return m;
  const [rows, subs] = await Promise.all([db.select({
    id: schema.checklistItems.taskId,
    total: count(),
    done: sql<number>`count(*) filter (where ${schema.checklistItems.done})`.mapWith(Number),
  }).from(schema.checklistItems).where(inArray(schema.checklistItems.taskId, taskIds)).groupBy(schema.checklistItems.taskId), subtaskCounts(taskIds)]);
  for (const r of rows) m.set(r.id, { done: r.done, total: r.total });
  for (const [id, s] of subs) { const c = m.get(id) ?? { done: 0, total: 0 }; m.set(id, { done: c.done + s.done, total: c.total + s.total }); }
  return m;
}

export const getProjects = cache(async () =>
  db.select({ id: schema.projects.id, name: schema.projects.name, color: schema.projects.color }).from(schema.projects)
    .where(eq(schema.projects.archived, false)).orderBy(asc(schema.projects.name)));
export type ProjectOption = Awaited<ReturnType<typeof getProjects>>[number];

/** Titles of the parents of these sub-tasks, for "part of …" labels in lists. */
export async function parentTitles(parentIds: (string | null)[]) {
  const ids = [...new Set(parentIds.filter((x): x is string => !!x))];
  if (!ids.length) return new Map<string, string>();
  const rows = await db.select({ id: tasks.id, title: tasks.title }).from(tasks).where(inArray(tasks.id, ids));
  return new Map(rows.map((r) => [r.id, r.title]));
}
