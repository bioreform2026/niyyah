"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { and, eq, isNull, sql, count } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import type { Prayer, SalahStatus } from "@/db/schema";
import { currentUser, endSession, requireUser, startSession } from "./auth";
import { addDays, todayIn } from "./time";
import { CITIES } from "./cities";
import { describeRepeat, materializeRoutines } from "./routines";
import { pushTo } from "./push";

const { users, tasks, routines, checklistItems, requests, comments, notifications, salahLogs, dayLogs, objectives, keyResults, krCheckins } = schema;

const refresh = () => revalidatePath("/", "layout");

async function notify(userId: string | null | undefined, actorId: string, text: string, href: string) {
  if (!userId || userId === actorId) return;
  await db.insert(notifications).values({ userId, actorId, text, href });
  // send to phones after the response, so the person clicking never waits on push services
  after(() => pushTo(userId, { title: "Niyyah", body: text, url: href, tag: href }));
}

async function requireAdmin() {
  const u = await requireUser();
  if (u.role !== "admin") throw new Error("Only admins can do this");
  return u;
}

/* ---------------- auth ---------------- */

export async function login(_: unknown, form: FormData) {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  const [u] = await db.select().from(users).where(eq(users.email, email));
  if (!u || !u.active || !(await bcrypt.compare(password, u.passwordHash))) {
    return { error: "That email and password don't match an account." };
  }
  await startSession(u.id);
  redirect("/");
}

export async function logout() {
  await endSession();
  redirect("/login");
}

export async function setupFirstAdmin(_: unknown, form: FormData) {
  const [{ n }] = await db.select({ n: count() }).from(users);
  if (n > 0) return { error: "Setup is already done. Sign in instead." };
  const parsed = z.object({
    name: z.string().min(2), email: z.string().email(), password: z.string().min(8),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Enter your name, a valid email and a password of 8 or more characters." };
  const [u] = await db.insert(users).values({
    name: parsed.data.name, email: parsed.data.email.toLowerCase(), passwordHash: await bcrypt.hash(parsed.data.password, 10),
    role: "admin", faithMode: form.get("faithMode") === "on", title: "Founder",
  }).returning();
  await startSession(u.id);
  redirect("/");
}

/* ---------------- tasks ---------------- */

const taskInput = z.object({
  title: z.string().trim().min(1).max(300),
  description: z.string().max(10000).optional().nullable(),
  assigneeId: z.string().uuid().optional().nullable(),
  priority: z.enum(["low", "normal", "high", "urgent"]).default("normal"),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  block: z.enum(["fajr", "dhuhr", "asr", "maghrib", "isha"]).optional().nullable(),
  keyResultId: z.string().uuid().optional().nullable(),
});

export async function createTask(input: z.input<typeof taskInput>) {
  const me = await requireUser();
  const data = taskInput.parse(input);
  const [t] = await db.insert(tasks).values({ ...data, assigneeId: data.assigneeId ?? me.id, creatorId: me.id }).returning();
  await notify(t.assigneeId, me.id, `${me.name} assigned you “${t.title}”`, `/tasks/${t.number}`);
  refresh();
  return { number: t.number };
}

export async function updateTask(id: string, patch: Partial<z.input<typeof taskInput>> & { status?: "todo" | "doing" | "done" }) {
  const me = await requireUser();
  const data = taskInput.partial().extend({ status: z.enum(["todo", "doing", "done"]).optional() }).parse(patch);
  const [before] = await db.select().from(tasks).where(eq(tasks.id, id));
  if (!before) throw new Error("Task not found");
  const values: Partial<typeof tasks.$inferInsert> = { ...data, updatedAt: new Date() };
  if (data.status) values.completedAt = data.status === "done" ? new Date() : null;
  const [t] = await db.update(tasks).set(values).where(eq(tasks.id, id)).returning();
  if (data.assigneeId && data.assigneeId !== before.assigneeId) {
    await notify(data.assigneeId, me.id, `${me.name} assigned you “${t.title}”`, `/tasks/${t.number}`);
  }
  if (data.status === "done" && before.status !== "done" && before.creatorId !== me.id) {
    await notify(before.creatorId, me.id, `${me.name} completed “${t.title}”`, `/tasks/${t.number}`);
  }
  refresh();
}

export async function toggleTask(id: string) {
  const [t] = await db.select({ status: tasks.status }).from(tasks).where(eq(tasks.id, id));
  await updateTask(id, { status: t?.status === "done" ? "todo" : "done" });
}

export async function deleteTask(id: string) {
  const me = await requireUser();
  const [t] = await db.select().from(tasks).where(eq(tasks.id, id));
  if (!t) return;
  if (t.creatorId !== me.id && me.role !== "admin") throw new Error("Only the creator or an admin can delete a task");
  await db.delete(comments).where(and(eq(comments.parentType, "task"), eq(comments.parentId, id)));
  await db.delete(tasks).where(eq(tasks.id, id));
  refresh();
  redirect("/tasks");
}

/* ---------------- routines & rollover ---------------- */

const routineInput = z.object({
  title: z.string().trim().min(1).max(300),
  description: z.string().max(10000).optional().nullable(),
  assigneeId: z.string().uuid(),
  priority: z.enum(["low", "normal", "high", "urgent"]).default("normal"),
  block: z.enum(["fajr", "dhuhr", "asr", "maghrib", "isha"]).optional().nullable(),
  keyResultId: z.string().uuid().optional().nullable(),
  days: z.array(z.number().int().min(0).max(6)).default([]),
  monthDay: z.number().int().min(1).max(31).optional().nullable(),
});

export async function createRoutine(input: z.input<typeof routineInput>) {
  const me = await requireUser();
  const d = routineInput.parse(input);
  if (!d.monthDay && !d.days.length) throw new Error("Pick at least one day for the routine");
  const [r] = await db.insert(routines).values({
    ...d, days: d.monthDay ? "" : [...new Set(d.days)].sort().join(","), monthDay: d.monthDay ?? null, creatorId: me.id,
  }).returning();
  const [assignee] = await db.select().from(users).where(eq(users.id, r.assigneeId));
  if (assignee) await materializeRoutines(assignee.id, todayIn(assignee.timezone), true);
  await notify(r.assigneeId, me.id, `${me.name} set up a routine for you: “${r.title}” (${describeRepeat(r)})`, "/tasks?scope=routines");
  refresh();
}

export async function updateRoutine(id: string, patch: { active?: boolean; title?: string; assigneeId?: string; days?: number[]; monthDay?: number | null; block?: Prayer | null; priority?: "low" | "normal" | "high" | "urgent"; keyResultId?: string | null }) {
  await requireUser();
  const values: Partial<typeof routines.$inferInsert> = { ...patch, days: patch.days ? [...new Set(patch.days)].sort().join(",") : undefined };
  await db.update(routines).set(values).where(eq(routines.id, id));
  refresh();
}

export async function deleteRoutine(id: string) {
  const me = await requireUser();
  const [r] = await db.select().from(routines).where(eq(routines.id, id));
  if (!r) return;
  if (r.creatorId !== me.id && r.assigneeId !== me.id && me.role !== "admin") throw new Error("Only the creator, the assignee or an admin can delete a routine");
  await db.delete(routines).where(eq(routines.id, id)); // past tasks stay, unlinked
  refresh();
}

/** Move all of my overdue open tasks to today. */
export async function rollOverdue() {
  const me = await requireUser();
  const today = todayIn(me.timezone);
  await db.update(tasks).set({ dueDate: today, updatedAt: new Date() })
    .where(and(eq(tasks.assigneeId, me.id), sql`${tasks.status} <> 'done'`, sql`${tasks.dueDate} < ${today}`, isNull(tasks.routineId)));
  refresh();
}

/* ---------------- checklists ---------------- */

export async function addChecklistItem(taskId: string, text: string) {
  await requireUser();
  const t = text.trim();
  if (!t) return;
  const [{ n }] = await db.select({ n: count() }).from(checklistItems).where(eq(checklistItems.taskId, taskId));
  await db.insert(checklistItems).values({ taskId, text: t.slice(0, 500), position: n });
  refresh();
}

export async function toggleChecklistItem(id: string, done: boolean) {
  await requireUser();
  await db.update(checklistItems).set({ done }).where(eq(checklistItems.id, id));
  refresh();
}

export async function renameChecklistItem(id: string, text: string) {
  await requireUser();
  const t = text.trim();
  if (!t) return;
  await db.update(checklistItems).set({ text: t.slice(0, 500) }).where(eq(checklistItems.id, id));
  refresh();
}

export async function deleteChecklistItem(id: string) {
  await requireUser();
  await db.delete(checklistItems).where(eq(checklistItems.id, id));
  refresh();
}

/* ---------------- comments ---------------- */

/** People named with @firstname in a piece of text. */
async function mentioned(text: string) {
  const names = [...text.matchAll(/(?:^|\s)@([\p{L}][\p{L}.]*)/gu)].map((m) => m[1].toLowerCase());
  if (!names.length) return [];
  const team = await db.select({ id: users.id, name: users.name }).from(users).where(eq(users.active, true));
  return team.filter((u) => names.some((n) => u.name.toLowerCase().split(/\s+/).some((p) => p === n || (n.length >= 3 && p.startsWith(n))))).map((u) => u.id);
}

export async function addComment(parentType: "task" | "request", parentId: string, body: string) {
  const me = await requireUser();
  const text = body.trim();
  if (!text) return;
  await db.insert(comments).values({ parentType, parentId, authorId: me.id, body: text });
  const tagged = await mentioned(text);
  if (parentType === "task") {
    const [t] = await db.select().from(tasks).where(eq(tasks.id, parentId));
    if (t) {
      const href = `/tasks/${t.number}`;
      for (const uid of tagged) await notify(uid, me.id, `${me.name} mentioned you on “${t.title}”`, href);
      for (const uid of new Set([t.assigneeId, t.creatorId])) if (uid && !tagged.includes(uid)) await notify(uid, me.id, `${me.name} commented on “${t.title}”`, href);
    }
  } else {
    const [r] = await db.select().from(requests).where(eq(requests.id, parentId));
    if (r) {
      const href = `/requests/${r.number}`;
      for (const uid of tagged) if (uid !== r.fromId && uid !== r.toId) await notify(uid, me.id, `${me.name} mentioned you on “${r.title}”`, href);
      if (me.id === r.toId && r.status === "open") {
        await db.update(requests).set({ status: "answered", updatedAt: new Date() }).where(eq(requests.id, r.id));
        await notify(r.fromId, me.id, `${me.name} replied to “${r.title}”`, href);
      } else {
        await db.update(requests).set({ updatedAt: new Date() }).where(eq(requests.id, r.id));
        await notify(me.id === r.fromId ? r.toId : r.fromId, me.id, `${me.name} replied to “${r.title}”`, href);
      }
    }
  }
  refresh();
}

export async function editComment(id: string, body: string) {
  const me = await requireUser();
  const text = body.trim();
  if (!text) return;
  const [c] = await db.select().from(comments).where(eq(comments.id, id));
  if (!c || c.authorId !== me.id) throw new Error("You can only edit your own comments");
  await db.update(comments).set({ body: text }).where(eq(comments.id, id));
  refresh();
}

export async function deleteComment(id: string) {
  const me = await requireUser();
  const [c] = await db.select().from(comments).where(eq(comments.id, id));
  if (!c) return;
  if (c.authorId !== me.id && me.role !== "admin") throw new Error("You can only delete your own comments");
  await db.delete(comments).where(eq(comments.id, id));
  refresh();
}

/* ---------------- requests (tickets & update asks) ---------------- */

const requestInput = z.object({
  type: z.enum(["ticket", "update"]),
  title: z.string().trim().min(1).max(300),
  body: z.string().max(10000).optional().nullable(),
  toId: z.string().uuid(),
  taskId: z.string().uuid().optional().nullable(),
  keyResultId: z.string().uuid().optional().nullable(),
  priority: z.enum(["low", "normal", "high", "urgent"]).default("normal"),
  dueDate: z.string().optional().nullable(),
});

export async function createRequest(input: z.input<typeof requestInput>) {
  const me = await requireUser();
  const data = requestInput.parse(input);
  const [r] = await db.insert(requests).values({ ...data, fromId: me.id }).returning();
  const verb = r.type === "update" ? "asked you for an update" : "raised a ticket for you";
  await notify(r.toId, me.id, `${me.name} ${verb}: “${r.title}”`, `/requests/${r.number}`);
  refresh();
  return { number: r.number };
}

export async function setRequestStatus(id: string, status: "open" | "answered" | "closed") {
  const me = await requireUser();
  const [r] = await db.update(requests).set({ status, updatedAt: new Date() }).where(eq(requests.id, id)).returning();
  if (r && status === "closed") await notify(me.id === r.fromId ? r.toId : r.fromId, me.id, `${me.name} closed “${r.title}”`, `/requests/${r.number}`);
  refresh();
}

export async function updateRequest(id: string, patch: { title?: string; body?: string | null; toId?: string; priority?: "low" | "normal" | "high" | "urgent"; dueDate?: string | null; type?: "ticket" | "update" }) {
  const me = await requireUser();
  const [r] = await db.select().from(requests).where(eq(requests.id, id));
  if (!r) return;
  if (r.fromId !== me.id && me.role !== "admin") throw new Error("Only the person who raised it or an admin can edit this");
  const d = requestInput.partial().parse(patch);
  if (d.title !== undefined && !d.title) throw new Error("A request needs a title");
  await db.update(requests).set({ ...d, updatedAt: new Date() }).where(eq(requests.id, id));
  if (d.toId && d.toId !== r.toId) await notify(d.toId, me.id, `${me.name} sent you “${d.title ?? r.title}”`, `/requests/${r.number}`);
  refresh();
}

export async function deleteRequest(id: string) {
  const me = await requireUser();
  const [r] = await db.select().from(requests).where(eq(requests.id, id));
  if (!r) return;
  if (r.fromId !== me.id && me.role !== "admin") throw new Error("Only the person who raised it or an admin can delete this");
  await db.delete(comments).where(and(eq(comments.parentType, "request"), eq(comments.parentId, id)));
  await db.delete(requests).where(eq(requests.id, id));
  refresh();
  redirect("/requests");
}

/** Convert a ticket into a task for the recipient, keeping the link. */
export async function requestToTask(id: string) {
  const me = await requireUser();
  const [r] = await db.select().from(requests).where(eq(requests.id, id));
  if (!r) return;
  const [t] = await db.insert(tasks).values({
    title: r.title, description: r.body, assigneeId: r.toId, creatorId: me.id, priority: r.priority, keyResultId: r.keyResultId, dueDate: r.dueDate,
  }).returning();
  await db.update(requests).set({ taskId: t.id, updatedAt: new Date() }).where(eq(requests.id, id));
  refresh();
  redirect(`/tasks/${t.number}`);
}

/* ---------------- salah & day ---------------- */

export async function logSalah(prayer: Prayer, status: SalahStatus | null, date?: string) {
  const me = await requireUser();
  if (!me.faithMode) return;
  const today = todayIn(me.timezone);
  const d = date ?? today;
  if (d !== today && d !== addDays(today, -1)) throw new Error("You can log today and yesterday");
  if (!status) {
    await db.delete(salahLogs).where(and(eq(salahLogs.userId, me.id), eq(salahLogs.date, d), eq(salahLogs.prayer, prayer)));
  } else {
    await db.insert(salahLogs).values({ userId: me.id, date: d, prayer, status })
      .onConflictDoUpdate({ target: [salahLogs.userId, salahLogs.date, salahLogs.prayer], set: { status, loggedAt: new Date() } });
  }
  refresh();
}

export async function closeDay(input: { wentWell?: string; improve?: string; gratitude?: string }) {
  const me = await requireUser();
  const date = todayIn(me.timezone);
  const v = { wentWell: input.wentWell?.trim() || null, improve: input.improve?.trim() || null, gratitude: input.gratitude?.trim() || null };
  await db.insert(dayLogs).values({ userId: me.id, date, ...v })
    .onConflictDoUpdate({ target: [dayLogs.userId, dayLogs.date], set: { ...v, closedAt: new Date() } });
  refresh();
}

/* ---------------- OKRs ---------------- */

export async function createObjective(input: { title: string; description?: string; quarter: string; ownerId?: string }) {
  const me = await requireUser();
  const title = input.title.trim();
  if (!title) throw new Error("Give the objective a title");
  const [o] = await db.insert(objectives).values({ title, description: input.description?.trim() || null, quarter: input.quarter, ownerId: input.ownerId ?? me.id }).returning();
  refresh();
  return { id: o.id };
}

export async function updateObjective(id: string, patch: { title?: string; description?: string | null; ownerId?: string; archived?: boolean }) {
  await requireUser();
  await db.update(objectives).set(patch).where(eq(objectives.id, id));
  refresh();
}

export async function deleteObjective(id: string) {
  const me = await requireUser();
  const [o] = await db.select().from(objectives).where(eq(objectives.id, id));
  if (!o) return;
  if (o.ownerId !== me.id && me.role !== "admin") throw new Error("Only the owner or an admin can delete an objective");
  await db.delete(objectives).where(eq(objectives.id, id));
  refresh();
}

const krInput = z.object({
  objectiveId: z.string().uuid(),
  title: z.string().trim().min(1),
  ownerId: z.string().uuid().optional(),
  metric: z.enum(["number", "percent", "currency", "tasks"]),
  startValue: z.coerce.number().default(0),
  targetValue: z.coerce.number().default(100),
  unit: z.string().optional().nullable(),
});

export async function createKeyResult(input: z.input<typeof krInput>) {
  const me = await requireUser();
  const d = krInput.parse(input);
  await db.insert(keyResults).values({ ...d, ownerId: d.ownerId ?? me.id, currentValue: d.startValue });
  refresh();
}

export async function updateKeyResult(id: string, patch: { title?: string; ownerId?: string; startValue?: number; targetValue?: number; unit?: string | null }) {
  await requireUser();
  if (patch.title !== undefined && !patch.title.trim()) throw new Error("A key result needs a title");
  await db.update(keyResults).set({ ...patch, title: patch.title?.trim() }).where(eq(keyResults.id, id));
  refresh();
}

export async function deleteKeyResult(id: string) {
  await requireUser();
  await db.delete(keyResults).where(eq(keyResults.id, id));
  refresh();
}

export async function checkInKeyResult(id: string, value: number, confidence: number, note?: string) {
  const me = await requireUser();
  await db.insert(krCheckins).values({ keyResultId: id, userId: me.id, value, confidence, note: note?.trim() || null });
  await db.update(keyResults).set({ currentValue: value, confidence }).where(eq(keyResults.id, id));
  refresh();
}

/* ---------------- team ---------------- */

const memberInput = z.object({
  name: z.string().trim().min(2),
  email: z.string().trim().email(),
  password: z.string().min(8),
  title: z.string().optional().nullable(),
  role: z.enum(["admin", "member"]).default("member"),
  faithMode: z.boolean().default(false),
  city: z.string().default("Hyderabad"),
});


export async function addMember(input: z.input<typeof memberInput>) {
  await requireAdmin();
  const d = memberInput.parse(input);
  const place = CITIES[d.city] ?? CITIES.Hyderabad;
  const email = d.email.toLowerCase();
  const [exists] = await db.select({ id: users.id }).from(users).where(eq(users.email, email));
  if (exists) return { error: "Someone with that email is already on the team." };
  await db.insert(users).values({
    name: d.name, email, title: d.title || null, role: d.role, faithMode: d.faithMode, city: d.city, ...place,
    passwordHash: await bcrypt.hash(d.password, 10),
    color: ["#1C4A32", "#2F5D8A", "#8A4B2F", "#5B3F8A", "#2F7A74", "#8A2F55"][Math.floor(Math.random() * 6)],
  });
  refresh();
  return { ok: true };
}

export async function updateMember(id: string, patch: { faithMode?: boolean; role?: "admin" | "member"; active?: boolean; title?: string | null; name?: string; city?: string }) {
  const me = await requireAdmin();
  if (patch.name !== undefined && patch.name.trim().length < 2) throw new Error("Enter a full name");
  if (patch.city) Object.assign(patch, CITIES[patch.city] ?? {});
  if (id === me.id && (patch.role === "member" || patch.active === false)) throw new Error("You can't remove your own admin access");
  await db.update(users).set(patch).where(eq(users.id, id));
  refresh();
}

export async function resetPassword(id: string, password: string) {
  await requireAdmin();
  if (password.length < 8) return { error: "Use 8 or more characters." };
  await db.update(users).set({ passwordHash: await bcrypt.hash(password, 10) }).where(eq(users.id, id));
  return { ok: true };
}

export async function updateProfile(input: { city?: string; madhab?: "hanafi" | "shafi"; password?: string; name?: string }) {
  const me = await requireUser();
  const patch: Partial<typeof users.$inferInsert> = {};
  if (input.name?.trim()) patch.name = input.name.trim();
  if (input.city && CITIES[input.city]) Object.assign(patch, { city: input.city, ...CITIES[input.city] });
  if (input.madhab) patch.madhab = input.madhab;
  if (input.password) {
    if (input.password.length < 8) return { error: "Use 8 or more characters for the password." };
    patch.passwordHash = await bcrypt.hash(input.password, 10);
  }
  await db.update(users).set(patch).where(eq(users.id, me.id));
  refresh();
  return { ok: true };
}

/* ---------------- notifications ---------------- */

const subInput = z.object({ endpoint: z.string().url(), keys: z.object({ p256dh: z.string().min(10), auth: z.string().min(5) }) });

export async function savePushSubscription(sub: unknown, userAgent?: string) {
  const me = await requireUser();
  const d = subInput.parse(sub);
  await db.insert(schema.pushSubscriptions).values({ userId: me.id, endpoint: d.endpoint, p256dh: d.keys.p256dh, auth: d.keys.auth, userAgent: userAgent?.slice(0, 300) })
    .onConflictDoUpdate({ target: schema.pushSubscriptions.endpoint, set: { userId: me.id, p256dh: d.keys.p256dh, auth: d.keys.auth } });
}

export async function removePushSubscription(endpoint: string) {
  const me = await requireUser();
  await db.delete(schema.pushSubscriptions).where(and(eq(schema.pushSubscriptions.endpoint, endpoint), eq(schema.pushSubscriptions.userId, me.id)));
}

export async function sendTestPush() {
  const me = await requireUser();
  await pushTo(me.id, { title: "Niyyah", body: "Notifications are on for this device.", url: "/", tag: "test" });
}

export async function markAllRead() {
  const me = await currentUser();
  if (!me) return;
  await db.update(notifications).set({ readAt: new Date() }).where(and(eq(notifications.userId, me.id), isNull(notifications.readAt)));
  refresh();
}

export async function markRead(id: string) {
  const me = await requireUser();
  await db.update(notifications).set({ readAt: sql`now()` }).where(and(eq(notifications.id, id), eq(notifications.userId, me.id)));
  refresh();
}
