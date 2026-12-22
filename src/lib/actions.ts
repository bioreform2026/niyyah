"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { and, desc, eq, gte, isNull, sql, count, inArray, or } from "drizzle-orm";
import { z } from "zod";
import { canEditKr, canEditObjective, canEditTask } from "./perm";
import { db, schema } from "@/db";
import type { Prayer, SalahStatus } from "@/db/schema";
import { cookies, headers } from "next/headers";
import { randomBytes } from "node:crypto";
import QRCode from "qrcode";
import { audit, clientIp, currentSessionId, currentUser, endSession, hashToken, requireUser, revokeSessions, startSession } from "./auth";
import { MFA_COOKIE, readMfaTicket, signMfaTicket } from "./session";
import { checkCode, hashRecovery, newRecoveryCodes, newSecret, openSecret, sealSecret } from "./mfa";
import { passwordProblem } from "./pwned";
import { getSetting } from "./settings";
import { addDays, todayIn, weekday, zoned } from "./time";
import { CITIES } from "./cities";
import { describeRepeat, materializeRoutines } from "./routines";
import { pushTo } from "./push";
import { runBackup } from "./backup";
import { TEMPLATES, type TemplateKey } from "./templates";

const { users, tasks, routines, checklistItems, requests, comments, notifications, salahLogs, dayLogs, objectives, keyResults, krCheckins } = schema;

const refresh = () => revalidatePath("/", "layout");

async function notify(userId: string | null | undefined, actorId: string, text: string, href: string) {
  if (!userId || userId === actorId) return;
  await db.insert(notifications).values({ userId, actorId, text, href });
  // send to phones after the response, so the person clicking never waits on push services
  after(() => pushTo(userId, { title: "Niyyah", body: text, url: href, tag: href }));
}

class Forbidden extends Error {}
const deny = (msg: string) => { throw new Forbidden(msg); };
type Me = Awaited<ReturnType<typeof requireUser>>;

/** Tasks: the creator, the assignee, the project lead or an admin may change them. */
async function taskFor(me: Me, taskId: string) {
  const [t] = await db.select().from(tasks).where(eq(tasks.id, taskId));
  if (!t) deny("That task no longer exists");
  if (canEditTask(me, t!)) return t!;
  return deny("Someone else made this task for someone else. You can comment on it or ask for an update.");
}

/** A task may point at a team key result, or at one of your own personal ones. */
async function assertKrLinkable(me: Me, krId: string | null | undefined) {
  if (!krId) return;
  const [row] = await db.select({ scope: objectives.scope, ownerId: objectives.ownerId }).from(keyResults).innerJoin(objectives, eq(keyResults.objectiveId, objectives.id)).where(eq(keyResults.id, krId));
  if (!row) deny("That key result no longer exists");
  if (row!.scope === "personal" && row!.ownerId !== me.id) deny("You can only link to your own personal goals");
}

/** Key results: their creator, their owner, or whoever can edit the objective. */
async function krFor(me: Me, krId: string) {
  const [row] = await db.select({ kr: keyResults, ownerId: objectives.ownerId, creatorId: objectives.creatorId, scope: objectives.scope }).from(keyResults).innerJoin(objectives, eq(keyResults.objectiveId, objectives.id)).where(eq(keyResults.id, krId));
  if (!row) deny("That key result no longer exists");
  if (!canEditKr(me, row!.kr, row!)) deny("Someone else set this key result up. Only its owner or the person who created it can change it.");
  return row!.kr;
}

async function requireAdmin() {
  const u = await requireUser();
  if (u.role !== "admin") throw new Error("Only admins can do this");
  return u;
}

/* ---------------- auth ---------------- */

// A real bcrypt hash of a random string, so unknown emails take as long as wrong passwords.
const DUMMY_HASH = "$2b$12$glwljlXqUhlmjwUkcsF/xOu03mrh39ixPZYfgBZhQfQsmh8u2CDgi";
const WINDOW = sql`now() - interval '15 minutes'`;

export async function login(_: unknown, form: FormData) {
  const email = String(form.get("email") ?? "").trim().toLowerCase().slice(0, 200);
  const password = String(form.get("password") ?? "").slice(0, 200);
  const ip = await clientIp();
  const [{ byEmail }] = await db.select({ byEmail: count() }).from(schema.loginAttempts).where(and(eq(schema.loginAttempts.email, email), gte(schema.loginAttempts.createdAt, WINDOW)));
  const [{ byIp }] = ip ? await db.select({ byIp: count() }).from(schema.loginAttempts).where(and(eq(schema.loginAttempts.ip, ip), gte(schema.loginAttempts.createdAt, WINDOW))) : [{ byIp: 0 }];
  if (byEmail >= 5 || byIp >= 20) {
    await audit(null, "login.blocked", email);
    return { error: "Too many attempts. Wait 15 minutes, or ask an admin to reset your password." };
  }
  const [u] = await db.select().from(users).where(eq(users.email, email));
  const ok = await bcrypt.compare(password, u?.passwordHash ?? DUMMY_HASH);
  if (!u || !u.active || !ok) {
    await db.insert(schema.loginAttempts).values({ email, ip });
    await audit(u?.id ?? null, "login.failed", email);
    return { error: "That email and password don't match an account." };
  }
  await db.delete(schema.loginAttempts).where(eq(schema.loginAttempts.email, email));
  if (u.mfaEnabledAt && u.mfaSecret) {
    (await cookies()).set(MFA_COOKIE, await signMfaTicket(u.id, u.sessionVersion), {
      httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 300,
    });
    await audit(u.id, "login.password_ok");
    return { mfa: true as const };
  }
  await startSession(u.id, u.sessionVersion);
  await audit(u.id, "login.success");
  redirect("/");
}

/** Second step: a 6-digit code from the authenticator app, or a one-time recovery code. */
export async function loginMfa(_: unknown, form: FormData) {
  const jar = await cookies();
  const ticket = await readMfaTicket(jar.get(MFA_COOKIE)?.value);
  if (!ticket) return { error: "That took too long. Sign in again.", restart: true };
  const key = `mfa:${ticket.uid}`;
  const [{ tries }] = await db.select({ tries: count() }).from(schema.loginAttempts).where(and(eq(schema.loginAttempts.email, key), gte(schema.loginAttempts.createdAt, WINDOW)));
  if (tries >= 5) { await audit(ticket.uid, "login.mfa_blocked"); return { error: "Too many wrong codes. Wait 15 minutes and try again.", mfa: true as const }; }
  const [u] = await db.select().from(users).where(eq(users.id, ticket.uid));
  if (!u || !u.active || u.sessionVersion !== ticket.v || !u.mfaSecret || !u.mfaEnabledAt) return { error: "Sign in again.", restart: true };
  const code = String(form.get("code") ?? "").slice(0, 40);
  let ok = false;
  const step = checkCode(openSecret(u.mfaSecret), code);
  if (step !== null && step > (u.mfaLastStep ?? 0)) {
    ok = true;
    await db.update(users).set({ mfaLastStep: step }).where(eq(users.id, u.id));
  } else if (/[a-z]/i.test(code)) {
    const h = hashRecovery(code);
    if (u.mfaRecovery.includes(h)) {
      ok = true;
      await db.update(users).set({ mfaRecovery: u.mfaRecovery.filter((x) => x !== h) }).where(eq(users.id, u.id));
      await audit(u.id, "mfa.recovery_used", `${u.mfaRecovery.length - 1} left`);
    }
  }
  if (!ok) {
    await db.insert(schema.loginAttempts).values({ email: key, ip: await clientIp() });
    await audit(u.id, "login.mfa_failed");
    return { error: "That code didn't work. Codes change every 30 seconds; use the newest one.", mfa: true as const };
  }
  await db.delete(schema.loginAttempts).where(eq(schema.loginAttempts.email, key));
  jar.delete(MFA_COOKIE);
  await startSession(u.id, u.sessionVersion);
  await audit(u.id, "login.success", "with two-step");
  redirect("/");
}

export async function logout() {
  const me = await currentUser();
  if (me) await audit(me.id, "logout");
  await endSession();
  redirect("/login");
}

/** Signs this person out on every device, then signs this browser back in. */
export async function signOutEverywhere() {
  const me = await requireUser();
  const [u] = await db.update(users).set({ sessionVersion: sql`${users.sessionVersion} + 1` }).where(eq(users.id, me.id)).returning();
  const sid = await startSession(u.id, u.sessionVersion);
  await revokeSessions(me.id, sid);
  await audit(me.id, "sessions.revoked");
  refresh();
}

/** Sign one device out (your own, or anyone's if you're an admin). */
export async function revokeSession(id: string) {
  const me = await requireUser();
  const [s] = await db.select().from(schema.sessions).where(eq(schema.sessions.id, id));
  if (!s || (s.userId !== me.id && me.role !== "admin")) throw new Error("That session doesn't exist");
  await db.update(schema.sessions).set({ revokedAt: new Date() }).where(eq(schema.sessions.id, id));
  await audit(me.id, "session.revoked", `${s.kind} ${s.userAgent?.slice(0, 80) ?? ""}`);
  refresh();
}

/* ---------------- two-step sign-in ---------------- */

export async function mfaBegin() {
  const me = await requireUser();
  if (me.mfaEnabledAt) return { error: "Two-step sign-in is already on." };
  const s = newSecret(me.email);
  await db.update(users).set({ mfaSecret: sealSecret(s.base32), mfaEnabledAt: null }).where(eq(users.id, me.id));
  const qr = await QRCode.toString(s.uri, { type: "svg", margin: 1, width: 184, color: { dark: "#292A2E", light: "#FFFFFF" } });
  return { qr, secret: s.base32.match(/.{1,4}/g)!.join(" ") };
}

export async function mfaConfirm(code: string) {
  const me = await requireUser();
  if (!me.mfaSecret || me.mfaEnabledAt) return { error: "Start again from Settings." };
  const step = checkCode(openSecret(me.mfaSecret), code);
  if (step === null) return { error: "That code didn't match. Check the time on your phone is automatic, and use the newest code." };
  const codes = newRecoveryCodes();
  await db.update(users).set({ mfaEnabledAt: new Date(), mfaLastStep: step, mfaRecovery: codes.map(hashRecovery) }).where(eq(users.id, me.id));
  await revokeSessions(me.id, await currentSessionId());
  await audit(me.id, "mfa.enabled");
  refresh();
  return { codes };
}

export async function mfaNewRecoveryCodes(code: string) {
  const me = await requireUser();
  if (!me.mfaSecret || !me.mfaEnabledAt) return { error: "Turn on two-step sign-in first." };
  const step = checkCode(openSecret(me.mfaSecret), code);
  if (step === null || step <= (me.mfaLastStep ?? 0)) return { error: "That code didn't work. Use the newest one." };
  const codes = newRecoveryCodes();
  await db.update(users).set({ mfaRecovery: codes.map(hashRecovery), mfaLastStep: step }).where(eq(users.id, me.id));
  await audit(me.id, "mfa.recovery_regenerated");
  return { codes };
}

export async function mfaDisable(password: string) {
  const me = await requireUser();
  if (await getSetting("requireMfa")) return { error: "Your workspace requires two-step sign-in, so it can't be turned off." };
  if (!(await bcrypt.compare(password.slice(0, 200), me.passwordHash))) return { error: "That password isn't right." };
  await db.update(users).set({ mfaSecret: null, mfaEnabledAt: null, mfaRecovery: [], mfaLastStep: null }).where(eq(users.id, me.id));
  await audit(me.id, "mfa.disabled");
  refresh();
  return { ok: true };
}

/** For a lost phone: an admin clears someone's two-step sign-in and signs them out everywhere. */
export async function adminResetMfa(userId: string) {
  const me = await requireAdmin();
  await db.update(users).set({ mfaSecret: null, mfaEnabledAt: null, mfaRecovery: [], mfaLastStep: null, sessionVersion: sql`${users.sessionVersion} + 1` }).where(eq(users.id, userId));
  await revokeSessions(userId);
  await audit(me.id, "mfa.reset_by_admin", userId);
  refresh();
}

export async function setRequireMfa(on: boolean) {
  const me = await requireAdmin();
  if (on && !me.mfaEnabledAt) return { error: "Turn on two-step sign-in for yourself first, so you can't lock yourself out." };
  await db.insert(schema.appSettings).values({ key: "requireMfa", value: on }).onConflictDoUpdate({ target: schema.appSettings.key, set: { value: on, updatedAt: new Date() } });
  await audit(me.id, on ? "workspace.require_mfa_on" : "workspace.require_mfa_off");
  refresh();
  return { ok: true };
}

/* ---------------- phone app ---------------- */

/** Gives the phone app a token for background reminder sync. Shown once, stored as a hash. */
export async function registerDevice(label?: string) {
  const me = await requireUser();
  const token = randomBytes(36).toString("base64url");
  const ua = `${(label ?? "Niyyah app").slice(0, 60)} · ${((await headers()).get("user-agent") ?? "").slice(0, 200)}`;
  await db.insert(schema.sessions).values({ userId: me.id, kind: "device", tokenHash: hashToken(token), userAgent: ua, ip: await clientIp() });
  // keep the newest five app installs per person
  const old = await db.select({ id: schema.sessions.id }).from(schema.sessions)
    .where(and(eq(schema.sessions.userId, me.id), eq(schema.sessions.kind, "device"), isNull(schema.sessions.revokedAt)))
    .orderBy(sql`${schema.sessions.createdAt} desc`).offset(5);
  for (const o of old) await db.update(schema.sessions).set({ revokedAt: new Date() }).where(eq(schema.sessions.id, o.id));
  await audit(me.id, "device.registered");
  return { token };
}

export async function setReminderTimes(input: { morningAt?: string; eveningAt?: string }) {
  const me = await requireUser();
  const hhmm = /^([01]\d|2[0-3]):[0-5]\d$/;
  const patch: Partial<typeof users.$inferInsert> = {};
  if (input.morningAt && hhmm.test(input.morningAt)) patch.morningAt = input.morningAt;
  if (input.eveningAt && hhmm.test(input.eveningAt)) patch.eveningAt = input.eveningAt;
  if (Object.keys(patch).length) await db.update(users).set(patch).where(eq(users.id, me.id));
  refresh();
}


export async function setupFirstAdmin(_: unknown, form: FormData) {
  const [{ n }] = await db.select({ n: count() }).from(users);
  if (n > 0) return { error: "Setup is already done. Sign in instead." };
  const parsed = z.object({
    name: z.string().trim().min(2).max(100), email: z.string().trim().email().max(200), password: z.string().min(10).max(200),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Enter your name, a valid email and a password of 10 or more characters." };
  const weakSetup = await passwordProblem(parsed.data.password, [parsed.data.name, parsed.data.email.split("@")[0]]);
  if (weakSetup) return { error: weakSetup };
  const [u] = await db.insert(users).values({
    name: parsed.data.name, email: parsed.data.email.toLowerCase(), passwordHash: await bcrypt.hash(parsed.data.password, 12),
    role: "admin", faithMode: form.get("faithMode") === "on", title: "Founder", color: "#0B7A5E",
  }).returning();
  await audit(u.id, "setup.admin_created", u.email);
  await startSession(u.id, u.sessionVersion);
  redirect("/");
}

/* ---------------- tasks ---------------- */

const HHMM = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const taskInput = z.object({
  title: z.string().trim().min(1).max(300),
  hours: z.number().min(0).max(1000).optional(),
  estimate: z.number().min(0).max(1000).nullable().optional(),
  niyyah: z.string().trim().max(300).nullable().optional(),
  description: z.string().max(10000).optional().nullable(),
  assigneeId: z.string().uuid().optional().nullable(),
  priority: z.enum(["low", "normal", "high", "urgent"]).default("normal"),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  dueTime: HHMM.optional().nullable(),
  remindBefore: z.number().int().min(0).max(10080).optional(),
  block: z.enum(["fajr", "dhuhr", "asr", "maghrib", "isha"]).optional().nullable(),
  keyResultId: z.string().uuid().optional().nullable(),
  projectId: z.string().uuid().optional().nullable(),
  parentId: z.string().uuid().optional().nullable(),
});

const taskPatch = z.object({
  title: z.string().trim().min(1).max(300).optional(),
  description: z.string().max(10000).optional().nullable(),
  assigneeId: z.string().uuid().optional().nullable(),
  priority: z.enum(["low", "normal", "high", "urgent"]).optional(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  dueTime: HHMM.optional().nullable(),
  block: z.enum(["fajr", "dhuhr", "asr", "maghrib", "isha"]).optional().nullable(),
  keyResultId: z.string().uuid().optional().nullable(),
  projectId: z.string().uuid().optional().nullable(),
  status: z.enum(["todo", "doing", "done"]).optional(),
  estimate: z.number().min(0).max(1000).nullable().optional(),
  niyyah: z.string().trim().max(300).nullable().optional(),
  /** for backfilling: the day a done task was actually finished */
  completedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

/** Reminder moment for a dated, timed task, in the assignee's own timezone. */
async function reminderFor(assigneeId: string, dueDate?: string | null, dueTime?: string | null, before = 0) {
  if (!dueDate || !dueTime) return null;
  const [u] = await db.select({ tz: users.timezone }).from(users).where(eq(users.id, assigneeId));
  return new Date(zoned(dueDate, dueTime, u?.tz ?? "Asia/Kolkata").getTime() - before * 60_000);
}

export async function createTask(input: z.input<typeof taskInput>) {
  const me = await requireUser();
  const { remindBefore, hours: spent, ...data } = taskInput.parse(input);
  await assertKrLinkable(me, data.keyResultId);
  if (data.dueTime && !data.dueDate) data.dueDate = todayIn(me.timezone);
  let position = 0;
  if (data.parentId) {
    // sub-tasks: one level deep, inside a task you can change, in the parent's project
    const parent = await taskFor(me, data.parentId);
    if (parent.parentId) deny("Sub-tasks can't have their own sub-tasks. Add a checklist instead.");
    data.projectId ??= parent.projectId;
    data.assigneeId ??= parent.assigneeId;
    const [{ n }] = await db.select({ n: count() }).from(tasks).where(eq(tasks.parentId, parent.id));
    position = n;
  }
  const assigneeId = data.assigneeId ?? me.id;
  const remindAt = await reminderFor(assigneeId, data.dueDate, data.dueTime, remindBefore);
  const [t] = await db.insert(tasks).values({ ...data, assigneeId, remindAt, position, creatorId: me.id }).returning();
  if (spent && spent > 0) {
    await db.insert(schema.timeEntries).values({ taskId: t.id, userId: me.id, minutes: Math.round(spent * 60), day: todayIn(me.timezone), note: "Logged when the task was added" });
    await syncHours(t.id);
  }
  await db.insert(schema.taskEvents).values({ taskId: t.id, actorId: me.id, field: "created" });
  await notify(t.assigneeId, me.id, `${me.name} assigned you “${t.title}”`, `/tasks/${t.number}`);
  refresh();
  return { number: t.number, id: t.id };
}

export async function updateTask(id: string, patch: Partial<z.input<typeof taskInput>> & { status?: "todo" | "doing" | "done" }) {
  const me = await requireUser();
  // no defaults here: a field that wasn't sent must stay as it is
  const data = taskPatch.parse(patch);
  const before = await taskFor(me, id);
  if ("keyResultId" in data) await assertKrLinkable(me, data.keyResultId);
  const values: Partial<typeof tasks.$inferInsert> = { ...data, updatedAt: new Date() };
  if (data.status) values.completedAt = data.status === "done" ? new Date() : null;
  if (data.completedOn) {
    if (data.completedOn > todayIn(me.timezone)) deny("A task can't be finished on a day that hasn't happened yet");
    values.completedAt = zoned(data.completedOn, "17:00", me.timezone);
    values.status = "done";
    delete (values as Record<string, unknown>).completedOn;
  }
  if ("dueDate" in data || "dueTime" in data || "assigneeId" in data) {
    const date = "dueDate" in data ? data.dueDate : before.dueDate;
    const time = "dueTime" in data ? data.dueTime : before.dueTime;
    values.remindAt = await reminderFor(data.assigneeId ?? before.assigneeId ?? me.id, date, time);
  }
  const [t] = await db.update(tasks).set(values).where(eq(tasks.id, id)).returning();
  // history: one row per field that actually changed
  const tracked = ["title", "status", "assigneeId", "priority", "dueDate", "dueTime", "block", "keyResultId", "projectId", "description"] as const;
  const changes = tracked.filter((f) => f in data && (data as Record<string, unknown>)[f] !== undefined && String(before[f] ?? "") !== String(t[f] ?? ""))
    .map((f) => ({ taskId: id, actorId: me.id, field: f, fromValue: f === "description" ? null : before[f] == null ? null : String(before[f]).slice(0, 300), toValue: f === "description" ? null : t[f] == null ? null : String(t[f]).slice(0, 300) }));
  if (changes.length) await db.insert(schema.taskEvents).values(changes);
  if (data.assigneeId && data.assigneeId !== before.assigneeId) {
    await notify(data.assigneeId, me.id, `${me.name} assigned you “${t.title}”`, `/tasks/${t.number}`);
  }
  if (data.status === "done" && before.status !== "done" && before.creatorId !== me.id) {
    await notify(before.creatorId, me.id, `${me.name} completed “${t.title}”`, `/tasks/${t.number}`);
  }
  refresh();
}

/** Push a task's reminder later without fuss: "1h", "tonight", "tomorrow" (same time), "nextweek". */
export async function snoozeTask(id: string, preset: "1h" | "3h" | "tonight" | "tomorrow" | "nextweek") {
  const me = await requireUser();
  const t = await taskFor(me, id);
  const tz = me.timezone;
  const today = todayIn(tz);
  const now = Date.now();
  const time = t.dueTime ?? "10:00";
  let patch: Partial<typeof tasks.$inferInsert>;
  if (preset === "1h" || preset === "3h") {
    patch = { remindAt: new Date(now + (preset === "1h" ? 1 : 3) * 3600_000), dueDate: t.dueDate && t.dueDate > today ? t.dueDate : today };
  } else if (preset === "tonight") {
    patch = { remindAt: zoned(today, "21:00", tz), dueDate: today };
  } else {
    const date = preset === "tomorrow" ? addDays(today, 1) : addDays(today, ((8 - new Date(today + "T00:00:00Z").getUTCDay()) % 7) || 7);
    patch = { dueDate: date, remindAt: zoned(date, time, tz) };
  }
  await db.update(tasks).set({ ...patch, updatedAt: new Date() }).where(eq(tasks.id, id));
  if (patch.dueDate !== t.dueDate) await db.insert(schema.taskEvents).values({ taskId: id, actorId: me.id, field: "dueDate", fromValue: t.dueDate, toValue: patch.dueDate ?? null });
  refresh();
}

/** Ticks a task on or off. When that finishes the last open sub-task, says so, so the parent can be closed too. */
export async function toggleTask(id: string) {
  const [t] = await db.select({ status: tasks.status, parentId: tasks.parentId }).from(tasks).where(eq(tasks.id, id));
  const next = t?.status === "done" ? "todo" : "done";
  await updateTask(id, { status: next });
  if (next !== "done" || !t?.parentId) return { parentReady: null };
  const [p] = await db.select({ id: tasks.id, title: tasks.title, status: tasks.status }).from(tasks).where(eq(tasks.id, t.parentId));
  const [{ open }] = await db.select({ open: count() }).from(tasks).where(and(eq(tasks.parentId, t.parentId), sql`${tasks.status} <> 'done'`));
  return { parentReady: p && p.status !== "done" && open === 0 ? { id: p.id, title: p.title } : null };
}

/** Calls colleagues to pray together: everyone with faith features on, at the same city, gets a ping. Once per prayer per day. */
export async function callJamaah(input: { prayer: string; time: string; place: string }) {
  const me = await requireUser();
  const d = z.object({ prayer: z.string().min(2).max(20), time: z.string().min(3).max(20), place: z.string().trim().max(60) }).parse(input);
  const key = `jamaah:${me.id}:${todayIn(me.timezone)}:${d.prayer}`;
  const [seen] = await db.select({ id: schema.auditLog.id }).from(schema.auditLog).where(and(eq(schema.auditLog.action, "jamaah.called"), eq(schema.auditLog.target, key))).limit(1);
  if (seen) deny(`You've already called ${d.prayer} jamaah today`);
  const people = await db.select({ id: users.id, city: users.city }).from(users).where(and(eq(users.active, true), eq(users.faithMode, true)));
  const near = people.filter((p) => p.id !== me.id && (!me.city || !p.city || p.city === me.city));
  const text = `${me.name.split(" ")[0]} is calling ${d.prayer} jamaah at ${d.time}${d.place ? `, ${d.place}` : ""}. Join?`;
  for (const p of near) await notify(p.id, me.id, text, "/");
  await audit(me.id, "jamaah.called", key);
  return { sent: near.length };
}

/** Starts a timer on a task. Only one runs at a time per person: starting one stops the others. */
export async function startTimer(id: string) {
  const me = await requireUser();
  await taskFor(me, id);
  const running = await db.select({ id: tasks.id }).from(tasks).where(and(sql`${tasks.timerStartedAt} is not null`, or(eq(tasks.assigneeId, me.id), and(isNull(tasks.assigneeId), eq(tasks.creatorId, me.id)))));
  for (const r of running) if (r.id !== id) await stopTimer(r.id);
  await db.update(tasks).set({ timerStartedAt: new Date(), status: sql`case when ${tasks.status} = 'todo' then 'doing'::task_status else ${tasks.status} end` }).where(eq(tasks.id, id));
  refresh();
}

/** Recounts a task's hours from its time entries, so the total and the log always agree. */
async function syncHours(taskId: string) {
  const [r] = await db.select({ m: sql<number>`coalesce(sum(${schema.timeEntries.minutes}), 0)`.mapWith(Number) }).from(schema.timeEntries).where(eq(schema.timeEntries.taskId, taskId));
  const hours = Math.max(0, Math.round((r.m / 60) * 100) / 100);
  await db.update(tasks).set({ hours, updatedAt: new Date() }).where(eq(tasks.id, taskId));
  return hours;
}

const dayInput = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/**
 * Logs time on a task: minutes, on a day (today or any earlier day), with an optional note.
 * Anyone who can change the task can log time on it.
 */
export async function logTime(taskId: string, input: { minutes: number; day?: string; note?: string }) {
  const me = await requireUser();
  await taskFor(me, taskId);
  const today = todayIn(me.timezone);
  const d = z.object({ minutes: z.number().int().min(1, "Enter at least 1 minute").max(24 * 60, "That's more than a day"), day: dayInput.optional(), note: z.string().trim().max(300).optional() }).parse(input);
  const day = d.day ?? today;
  if (day > today) deny("Time can't be logged on a day that hasn't happened yet");
  await db.insert(schema.timeEntries).values({ taskId, userId: me.id, minutes: d.minutes, day, note: d.note || null });
  const hours = await syncHours(taskId);
  refresh();
  return { hours };
}

/** Changes a time entry. Its author can, and so can anyone who can change the task. */
export async function editTimeEntry(id: string, input: { minutes?: number; day?: string; note?: string | null }) {
  const me = await requireUser();
  const [e] = await db.select().from(schema.timeEntries).where(eq(schema.timeEntries.id, id));
  if (!e) deny("That time entry no longer exists");
  if (e!.userId !== me.id) await taskFor(me, e!.taskId);
  const d = z.object({ minutes: z.number().int().min(1).max(24 * 60).optional(), day: dayInput.optional(), note: z.string().trim().max(300).nullable().optional() }).parse(input);
  if (d.day && d.day > todayIn(me.timezone)) deny("Time can't be logged on a day that hasn't happened yet");
  await db.update(schema.timeEntries).set({ ...d, note: d.note === undefined ? undefined : d.note || null }).where(eq(schema.timeEntries.id, id));
  const hours = await syncHours(e!.taskId);
  refresh();
  return { hours };
}

export async function deleteTimeEntry(id: string) {
  const me = await requireUser();
  const [e] = await db.select().from(schema.timeEntries).where(eq(schema.timeEntries.id, id));
  if (!e) return { hours: 0 };
  if (e.userId !== me.id) await taskFor(me, e.taskId);
  await db.delete(schema.timeEntries).where(eq(schema.timeEntries.id, id));
  const hours = await syncHours(e.taskId);
  refresh();
  return { hours };
}

/** Stops the timer and logs the time as an entry for today, to the nearest minute (at least 1). */
export async function stopTimer(id: string) {
  const me = await requireUser();
  const t = await taskFor(me, id);
  if (!t.timerStartedAt) return { hours: t.hours };
  const mins = Math.max(1, Math.round((Date.now() - t.timerStartedAt.getTime()) / 60000));
  await db.update(tasks).set({ timerStartedAt: null }).where(eq(tasks.id, id));
  await db.insert(schema.timeEntries).values({ taskId: id, userId: me.id, minutes: Math.min(mins, 24 * 60), day: todayIn(me.timezone), note: "Timer" });
  const hours = await syncHours(id);
  refresh();
  return { hours };
}

/** Quick adds (+15m, +30m, +1h) and typed totals. A typed total logs the difference as an adjustment. */
export async function logHours(id: string, input: { add?: number; total?: number }) {
  const me = await requireUser();
  const t = await taskFor(me, id);
  const add = input.add !== undefined ? z.number().min(-24).max(24).parse(input.add) : undefined;
  const total = input.total !== undefined ? z.number().min(0).max(10000).parse(input.total) : undefined;
  const minutes = Math.round(((total !== undefined ? total - t.hours : add ?? 0)) * 60);
  if (!minutes) return { hours: t.hours };
  await db.insert(schema.timeEntries).values({ taskId: id, userId: me.id, minutes, day: todayIn(me.timezone), note: total !== undefined ? "Total adjusted" : null });
  const hours = await syncHours(id);
  refresh();
  return { hours };
}

/** Saves the order someone dragged their tasks into. Only their own tasks move; anything else is ignored. */
export async function reorderTasks(ids: string[]) {
  const me = await requireUser();
  const ok = z.array(z.string().uuid()).min(1).max(300).parse(ids);
  const rows = await db.select({ id: tasks.id, assigneeId: tasks.assigneeId, creatorId: tasks.creatorId }).from(tasks).where(inArray(tasks.id, ok));
  const mine = new Set(rows.filter((r) => canEditTask(me, r)).map((r) => r.id));
  let i = 0;
  for (const id of ok) { i += 1; if (mine.has(id)) await db.update(tasks).set({ rank: i }).where(eq(tasks.id, id)); }
  refresh();
}

export async function reorderSubtasks(parentId: string, ids: string[]) {
  const me = await requireUser();
  await taskFor(me, parentId);
  const ok = z.array(z.string().uuid()).max(200).parse(ids);
  for (const [i, id] of ok.entries()) await db.update(tasks).set({ position: i }).where(and(eq(tasks.id, id), eq(tasks.parentId, parentId)));
  refresh();
}

export async function deleteTask(id: string, opts?: { stay?: boolean }) {
  const me = await requireUser();
  const [t] = await db.select().from(tasks).where(eq(tasks.id, id));
  if (!t) return;
  if (!canEditTask(me, t)) deny("Only the person who made this task or the person doing it can delete it");
  await db.delete(comments).where(and(eq(comments.parentType, "task"), eq(comments.parentId, id)));
  await db.delete(tasks).where(eq(tasks.id, id));
  await audit(me.id, "task.deleted", `BR-${t.number} ${t.title}`);
  refresh();
  if (!opts?.stay) redirect("/tasks");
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
  const me = await requireUser();
  const [r] = await db.select().from(routines).where(eq(routines.id, id));
  if (!r) return;
  if (!canEditTask(me, r)) deny("Only the person who made this routine or the person doing it can change it");
  if (patch.title !== undefined && (!patch.title.trim() || patch.title.length > 300)) deny("Give the routine a title");
  if (patch.days && patch.days.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) deny("Days must be 0 to 6");
  const values: Partial<typeof routines.$inferInsert> = { ...patch, days: patch.days ? [...new Set(patch.days)].sort().join(",") : undefined };
  await db.update(routines).set(values).where(eq(routines.id, id));
  refresh();
}

export async function deleteRoutine(id: string) {
  const me = await requireUser();
  const [r] = await db.select().from(routines).where(eq(routines.id, id));
  if (!r) return;
  if (!canEditTask(me, r)) deny("Only the person who made this routine or the person doing it can delete it");
  await db.delete(routines).where(eq(routines.id, id)); // past tasks stay, unlinked
  refresh();
}

/** Move all of my overdue open tasks to today. */
/** Overdue work from earlier days: pile it all on today, or spread it over the next working days (Friday stays light). */
export async function rollOverdue(mode: "today" | "spread" = "today") {
  const me = await requireUser();
  const today = todayIn(me.timezone);
  const late = and(eq(tasks.assigneeId, me.id), sql`${tasks.status} <> 'done'`, sql`${tasks.dueDate} < ${today}`, isNull(tasks.routineId));
  if (mode === "today") {
    await db.update(tasks).set({ dueDate: today, updatedAt: new Date() }).where(late);
  } else {
    const rows = await db.select({ id: tasks.id }).from(tasks).where(late).orderBy(sql`case ${tasks.priority} when 'urgent' then 0 when 'high' then 1 when 'medium' then 2 else 3 end`, tasks.dueDate);
    const days: string[] = [];
    for (let d = today; days.length < 5; d = addDays(d, 1)) if (weekday(d) !== 5 || days.length === 4) days.push(d);
    // most important first, two or three a day, Friday only if it has to
    for (let i = 0; i < rows.length; i++) await db.update(tasks).set({ dueDate: days[Math.min(days.length - 1, Math.floor(i / Math.max(1, Math.ceil(rows.length / days.length))))], updatedAt: new Date() }).where(eq(tasks.id, rows[i].id));
  }
  refresh();
}

/* ---------------- checklists ---------------- */

async function itemAccess(me: Me, itemId: string) {
  const [i] = await db.select({ taskId: checklistItems.taskId }).from(checklistItems).where(eq(checklistItems.id, itemId));
  if (!i) deny("That step no longer exists");
  await taskFor(me, i!.taskId);
}

export async function addChecklistItem(taskId: string, text: string) {
  await taskFor(await requireUser(), taskId);
  const t = text.trim().slice(0, 500);
  if (!t) return;
  const [{ n }] = await db.select({ n: count() }).from(checklistItems).where(eq(checklistItems.taskId, taskId));
  await db.insert(checklistItems).values({ taskId, text: t.slice(0, 500), position: n });
  refresh();
}

export async function toggleChecklistItem(id: string, done: boolean) {
  await itemAccess(await requireUser(), id);
  await db.update(checklistItems).set({ done }).where(eq(checklistItems.id, id));
  refresh();
}

export async function renameChecklistItem(id: string, text: string) {
  await itemAccess(await requireUser(), id);
  const t = text.trim();
  if (!t) return;
  await db.update(checklistItems).set({ text: t.slice(0, 500) }).where(eq(checklistItems.id, id));
  refresh();
}

export async function deleteChecklistItem(id: string) {
  await itemAccess(await requireUser(), id);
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

export async function addComment(parentType: "task" | "request" | "page", parentId: string, body: string) {
  const me = await requireUser();
  const text = body.trim().slice(0, 10000);
  if (!text || !["task", "request", "page"].includes(parentType)) return;
  await db.insert(comments).values({ parentType, parentId, authorId: me.id, body: text });
  const tagged = await mentioned(text);
  if (parentType === "task") {
    const [t] = await db.select().from(tasks).where(eq(tasks.id, parentId));
    if (t) {
      const href = `/tasks/${t.number}`;
      for (const uid of tagged) await notify(uid, me.id, `${me.name} mentioned you on “${t.title}”`, href);
      for (const uid of new Set([t.assigneeId, t.creatorId])) if (uid && !tagged.includes(uid)) await notify(uid, me.id, `${me.name} commented on “${t.title}”`, href);
    }
  } else if (parentType === "page") {
    const [pg] = await db.select().from(schema.pages).where(eq(schema.pages.id, parentId));
    if (pg) {
      const href = `/pages/${pg.number}`;
      for (const uid of tagged) await notify(uid, me.id, `${me.name} mentioned you on the page “${pg.title}”`, href);
      if (!tagged.includes(pg.authorId)) await notify(pg.authorId, me.id, `${me.name} commented on your page “${pg.title}”`, href);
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
  const text = body.trim().slice(0, 10000);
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
  const [cur] = await db.select().from(requests).where(eq(requests.id, id));
  if (!cur) return;
  if (me.role !== "admin" && cur.fromId !== me.id && cur.toId !== me.id) deny("Only the people on this request or an admin can change its status");
  const [r] = await db.update(requests).set({ status: z.enum(["open", "answered", "closed"]).parse(status), updatedAt: new Date() }).where(eq(requests.id, id)).returning();
  if (r && status === "closed") await notify(me.id === r.fromId ? r.toId : r.fromId, me.id, `${me.name} closed “${r.title}”`, `/requests/${r.number}`);
  refresh();
}

export async function updateRequest(id: string, patch: { title?: string; body?: string | null; toId?: string; priority?: "low" | "normal" | "high" | "urgent"; dueDate?: string | null; type?: "ticket" | "update" }) {
  const me = await requireUser();
  const [r] = await db.select().from(requests).where(eq(requests.id, id));
  if (!r) return;
  if (r.fromId !== me.id && me.role !== "admin") throw new Error("Only the person who raised it or an admin can edit this");
  const d = requestInput.extend({ priority: z.enum(["low", "normal", "high", "urgent"]).optional() }).partial().parse(patch);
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
  await audit(me.id, "request.deleted", `RQ-${r.number} ${r.title}`);
  refresh();
  redirect("/requests");
}

/** Convert a ticket into a task for the recipient, keeping the link. */
export async function requestToTask(id: string) {
  const me = await requireUser();
  const [r] = await db.select().from(requests).where(eq(requests.id, id));
  if (!r) return;
  if (me.role !== "admin" && r.fromId !== me.id && r.toId !== me.id) deny("Only the people on this request or an admin can turn it into a task");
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

export async function createObjective(input: { title: string; description?: string; quarter: string; ownerId?: string; parentId?: string | null; scope?: "team" | "personal"; niyyah?: string }) {
  const me = await requireUser();
  const d = z.object({ title: z.string().trim().min(1).max(300), description: z.string().max(5000).optional(), quarter: z.string().regex(/^\d{4}-Q[1-4]$/), ownerId: z.string().uuid().optional(), parentId: z.string().uuid().nullable().optional(), scope: z.enum(["team", "personal"]).default("team"), niyyah: z.string().trim().max(300).optional() }).parse(input);
  // a personal goal belongs to whoever makes it; only an admin can set one up for someone else
  const ownerId = d.scope === "personal" ? me.id : d.ownerId ?? me.id; // personal goals are always your own
  const [o] = await db.insert(objectives).values({ title: d.title, description: d.description?.trim() || null, quarter: d.quarter, ownerId, creatorId: me.id, niyyah: d.niyyah || null, parentId: d.scope === "personal" ? null : d.parentId ?? null, scope: d.scope }).returning();
  refresh();
  return { id: o.id };
}

export async function updateObjective(id: string, patch: { title?: string; description?: string | null; ownerId?: string; archived?: boolean; parentId?: string | null; niyyah?: string | null }) {
  const me = await requireUser();
  const [o] = await db.select().from(objectives).where(eq(objectives.id, id));
  if (!o) return;
  if (!canEditObjective(me, o)) deny("Only this objective's owner or the person who created it can change it");
  const d = z.object({ title: z.string().trim().min(1).max(300).optional(), description: z.string().max(5000).nullable().optional(), ownerId: z.string().uuid().optional(), archived: z.boolean().optional(), parentId: z.string().uuid().nullable().optional(), niyyah: z.string().trim().max(300).nullable().optional() }).parse(patch);
  if (d.parentId === id) deny("An objective can't support itself");
  if (o.scope === "personal" && d.parentId) deny("Personal goals stand on their own");
  await db.update(objectives).set(d).where(eq(objectives.id, id));
  refresh();
}

export async function deleteObjective(id: string) {
  const me = await requireUser();
  const [o] = await db.select().from(objectives).where(eq(objectives.id, id));
  if (!o) return;
  if (!canEditObjective(me, o)) deny("Only this objective's owner or the person who created it can delete it");
  await db.delete(objectives).where(eq(objectives.id, id));
  refresh();
}

const krInput = z.object({
  objectiveId: z.string().uuid(),
  title: z.string().trim().min(1),
  ownerId: z.string().uuid().optional(),
  metric: z.enum(["number", "percent", "currency", "tasks", "milestone"]),
  weight: z.coerce.number().min(0.25).max(5).default(1),
  startValue: z.coerce.number().default(0),
  targetValue: z.coerce.number().default(100),
  unit: z.string().optional().nullable(),
});

export async function createKeyResult(input: z.input<typeof krInput>) {
  const me = await requireUser();
  const d = krInput.parse(input);
  const [o] = await db.select({ ownerId: objectives.ownerId, creatorId: objectives.creatorId, scope: objectives.scope }).from(objectives).where(eq(objectives.id, d.objectiveId));
  if (!o) deny("That objective no longer exists");
  if (!canEditObjective(me, o!)) deny("Only this objective's owner or the person who created it can add key results");
  // personal goals: every key result is the owner's own
  await db.insert(keyResults).values({ ...d, ownerId: o!.scope === "personal" ? o!.ownerId : d.ownerId ?? me.id, creatorId: me.id, currentValue: d.startValue });
  refresh();
}

export async function updateKeyResult(id: string, patch: { title?: string; ownerId?: string; startValue?: number; targetValue?: number; unit?: string | null; weight?: number; metric?: "number" | "percent" | "currency" | "tasks" | "milestone" }) {
  await krFor(await requireUser(), id);
  if (patch.title !== undefined && !patch.title.trim()) throw new Error("A key result needs a title");
  await db.update(keyResults).set({ ...patch, title: patch.title?.trim() }).where(eq(keyResults.id, id));
  refresh();
}

export async function deleteKeyResult(id: string) {
  await krFor(await requireUser(), id);
  await db.delete(keyResults).where(eq(keyResults.id, id));
  refresh();
}

export async function checkInKeyResult(id: string, value: number, confidence: number, note?: string, day?: string) {
  const me = await requireUser();
  await krFor(me, id);
  if (!Number.isFinite(value) || !Number.isInteger(confidence) || confidence < 1 || confidence > 10) deny("Enter a number and a confidence from 1 to 10");
  note = note?.slice(0, 2000);
  const today = todayIn(me.timezone);
  if (day && (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day > today)) deny("Pick today or an earlier day");
  // a check-in for an earlier day slots into the history; the key result shows whichever is latest
  const at = !day || day === today ? new Date() : zoned(day, "18:00", me.timezone);
  await db.insert(krCheckins).values({ keyResultId: id, userId: me.id, value, confidence, note: note?.trim() || null, createdAt: at });
  const [latest] = await db.select().from(krCheckins).where(eq(krCheckins.keyResultId, id)).orderBy(desc(krCheckins.createdAt)).limit(1);
  await db.update(keyResults).set({ currentValue: latest.value, confidence: latest.confidence }).where(eq(keyResults.id, id));
  refresh();
}

/** Removes a check-in (a typo, a wrong number). The key result falls back to the check-in before it. */
export async function deleteCheckin(id: string) {
  const me = await requireUser();
  const [c] = await db.select().from(krCheckins).where(eq(krCheckins.id, id));
  if (!c) return;
  const kr = await krFor(me, c.keyResultId);
  await db.delete(krCheckins).where(eq(krCheckins.id, id));
  const [prev] = await db.select().from(krCheckins).where(eq(krCheckins.keyResultId, c.keyResultId)).orderBy(sql`${krCheckins.createdAt} desc`).limit(1);
  await db.update(keyResults).set({ currentValue: prev?.value ?? kr.startValue, confidence: prev?.confidence ?? 7 }).where(eq(keyResults.id, c.keyResultId));
  await audit(me.id, "kr.checkin_deleted", `${kr.title}: ${c.value}`);
  refresh();
}

/** Edits a check-in's note or confidence; the number itself is changed by a new check-in. */
export async function editCheckin(id: string, patch: { note?: string | null; confidence?: number }) {
  const me = await requireUser();
  const [c] = await db.select().from(krCheckins).where(eq(krCheckins.id, id));
  if (!c) return;
  await krFor(me, c.keyResultId);
  const v: Partial<typeof krCheckins.$inferInsert> = {};
  if (patch.note !== undefined) v.note = patch.note?.trim().slice(0, 2000) || null;
  if (patch.confidence !== undefined) { if (!Number.isInteger(patch.confidence) || patch.confidence < 1 || patch.confidence > 10) deny("Confidence is 1 to 10"); v.confidence = patch.confidence; }
  await db.update(krCheckins).set(v).where(eq(krCheckins.id, id));
  refresh();
}

/* ---------------- team ---------------- */

const memberInput = z.object({
  name: z.string().trim().min(2),
  email: z.string().trim().email(),
  password: z.string().min(10).max(200),
  title: z.string().max(100).optional().nullable(),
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
  const weak = await passwordProblem(d.password, [d.name, email.split("@")[0]]);
  if (weak) return { error: weak };
  await audit((await currentUser())?.id ?? null, "member.added", `${email} as ${d.role}`);
  await db.insert(users).values({
    name: d.name, email, title: d.title || null, role: d.role, faithMode: d.faithMode, city: d.city, ...place,
    passwordHash: await bcrypt.hash(d.password, 12),
    color: ["#0B7A5E", "#1F6B47", "#4B4FB8", "#AE2E24", "#206A83", "#9E4C00", "#5B7F24"][Math.floor(Math.random() * 7)],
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
  if (patch.active === false) { await revokeSessions(id); await audit(me.id, "member.deactivated", id); }
  refresh();
}

export async function resetPassword(id: string, password: string) {
  const me = await requireAdmin();
  const weak = await passwordProblem(password);
  if (weak) return { error: weak };
  await db.update(users).set({ passwordHash: await bcrypt.hash(password, 12), sessionVersion: sql`${users.sessionVersion} + 1` }).where(eq(users.id, id));
  await revokeSessions(id);
  await audit(me.id, "member.password_reset", id);
  return { ok: true };
}

export async function updateProfile(input: { city?: string; madhab?: "hanafi" | "shafi"; password?: string; name?: string }) {
  const me = await requireUser();
  const patch: Partial<typeof users.$inferInsert> = {};
  if (input.name?.trim()) patch.name = input.name.trim();
  if (input.city && CITIES[input.city]) Object.assign(patch, { city: input.city, ...CITIES[input.city] });
  if (input.madhab) patch.madhab = input.madhab;
  if (input.password) {
    const weak = await passwordProblem(input.password, [me.name, me.email.split("@")[0]]);
    if (weak) return { error: weak };
    patch.passwordHash = await bcrypt.hash(input.password, 12);
    patch.sessionVersion = me.sessionVersion + 1; // sign out other devices
  }
  if (input.name !== undefined && (input.name.trim().length < 2 || input.name.length > 100)) return { error: "Enter your full name." };
  await db.update(users).set(patch).where(eq(users.id, me.id));
  if (input.password) { const sid = await startSession(me.id, me.sessionVersion + 1); await revokeSessions(me.id, sid); await audit(me.id, "password.changed"); }
  refresh();
  return { ok: true };
}

/* ---------------- pages ---------------- */

const MAX_DOC = 600_000; // bytes of JSON per page

export async function createPage(input: { parentId?: string | null; template?: string; projectId?: string | null; objectiveId?: string | null }) {
  const me = await requireUser();
  const t = TEMPLATES[(input.template ?? "blank") as TemplateKey] ?? TEMPLATES.blank;
  if (input.parentId) {
    const [parent] = await db.select({ id: schema.pages.id }).from(schema.pages).where(eq(schema.pages.id, input.parentId));
    if (!parent) deny("That parent page no longer exists");
  }
  const [pg] = await db.insert(schema.pages).values({
    title: t.title, content: t.content, parentId: input.parentId ?? null, projectId: input.projectId ?? null, objectiveId: input.objectiveId ?? null,
    authorId: me.id, updatedById: me.id,
  }).returning();
  refresh();
  return { number: pg.number };
}

export async function savePage(id: string, input: { title: string; content: unknown; text: string; emoji?: string | null }) {
  const me = await requireUser();
  const title = (input.title ?? "").trim().slice(0, 255) || "Untitled";
  const json = JSON.stringify(input.content ?? null);
  if (json.length > MAX_DOC) deny("This page is too large to save. Split it into child pages.");
  const content = JSON.parse(json); // drop anything that isn't plain data
  if (content && content.type !== "doc") deny("That isn't page content");
  const [before] = await db.select().from(schema.pages).where(eq(schema.pages.id, id));
  if (!before) deny("That page no longer exists");
  // keep the previous state as a version, so any edit can be undone
  await db.insert(schema.pageVersions).values({ pageId: id, title: before!.title, content: before!.content, authorId: before!.updatedById });
  await db.update(schema.pages).set({
    title, content, text: (input.text ?? "").slice(0, 200_000), emoji: input.emoji?.slice(0, 8) ?? before!.emoji, updatedById: me.id, updatedAt: new Date(),
  }).where(eq(schema.pages.id, id));
  refresh();
}

export async function updatePageMeta(id: string, patch: { parentId?: string | null; projectId?: string | null; objectiveId?: string | null }) {
  await requireUser();
  if (patch.parentId) {
    // refuse moves that would put a page inside its own subtree
    let cur: string | null = patch.parentId;
    for (let i = 0; cur && i < 50; i++) {
      if (cur === id) deny("A page can't be moved under itself");
      const [row] = await db.select({ parentId: schema.pages.parentId }).from(schema.pages).where(eq(schema.pages.id, cur));
      cur = row?.parentId ?? null;
    }
  }
  await db.update(schema.pages).set({ ...patch, updatedAt: new Date() }).where(eq(schema.pages.id, id));
  refresh();
}

export async function restorePageVersion(versionId: string) {
  const me = await requireUser();
  const [v] = await db.select().from(schema.pageVersions).where(eq(schema.pageVersions.id, versionId));
  if (!v) deny("That version no longer exists");
  const [cur] = await db.select().from(schema.pages).where(eq(schema.pages.id, v!.pageId));
  await db.insert(schema.pageVersions).values({ pageId: cur.id, title: cur.title, content: cur.content, authorId: cur.updatedById });
  await db.update(schema.pages).set({ title: v!.title, content: v!.content, updatedById: me.id, updatedAt: new Date() }).where(eq(schema.pages.id, cur.id));
  refresh();
}

export async function archivePage(id: string, archived = true) {
  const me = await requireUser();
  const [pg] = await db.select().from(schema.pages).where(eq(schema.pages.id, id));
  if (!pg) return;
  if (me.role !== "admin" && pg.authorId !== me.id) deny("Only the page's author or an admin can archive it");
  await db.update(schema.pages).set({ archived }).where(eq(schema.pages.id, id));
  // children move up to the archived page's parent so they stay reachable
  if (archived) await db.update(schema.pages).set({ parentId: pg.parentId }).where(eq(schema.pages.parentId, id));
  await audit(me.id, archived ? "page.archived" : "page.restored", `${pg.number} ${pg.title}`);
  refresh();
  if (archived) redirect("/pages");
}

/* ---------------- projects ---------------- */

const projectInput = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().max(5000).optional().nullable(),
  leadId: z.string().uuid(),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#0B7A5E"),
  status: z.enum(["active", "paused", "done"]).default("active"),
  targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
});

export async function createProject(input: z.input<typeof projectInput>) {
  const me = await requireUser();
  const d = projectInput.parse(input);
  const [p] = await db.insert(schema.projects).values(d).returning();
  await notify(d.leadId, me.id, `${me.name} made you lead of the project “${p.name}”`, `/projects/${p.id}`);
  refresh();
  return { id: p.id };
}

export async function updateProject(id: string, patch: Partial<z.input<typeof projectInput>> & { archived?: boolean }) {
  const me = await requireUser();
  const [p] = await db.select().from(schema.projects).where(eq(schema.projects.id, id));
  if (!p) return;
  if (me.role !== "admin" && p.leadId !== me.id) deny("Only the project lead or an admin can change this project");
  const d = projectInput.extend({ color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(), status: z.enum(["active", "paused", "done"]).optional() }).partial().extend({ archived: z.boolean().optional() }).parse(patch);
  await db.update(schema.projects).set(d).where(eq(schema.projects.id, id));
  if (d.archived !== undefined) await audit(me.id, d.archived ? "project.archived" : "project.restored", p.name);
  refresh();
}

/** Deletes a project for good. Its tasks and docs stay; they just aren't in a project any more. */
export async function deleteProject(id: string) {
  const me = await requireUser();
  const [p] = await db.select().from(schema.projects).where(eq(schema.projects.id, id));
  if (!p) return;
  if (me.role !== "admin" && p.leadId !== me.id) deny("Only the project lead or an admin can delete this project");
  await db.delete(schema.projects).where(eq(schema.projects.id, id));
  await audit(me.id, "project.deleted", p.name);
  refresh();
}

/* ---------------- attachments ---------------- */

const BLOB_HOST = /^[a-z0-9]+\.(private|public)\.blob\.vercel-storage\.com$/;

async function canAttach(me: Me, parentType: string, parentId: string) {
  if (parentType === "task") await taskFor(me, parentId);
  else if (parentType === "request") {
    const [r] = await db.select().from(requests).where(eq(requests.id, parentId));
    if (!r) deny("That request no longer exists");
    if (me.role !== "admin" && r!.fromId !== me.id && r!.toId !== me.id) deny("Only the people on this request can attach files");
  } else if (parentType === "page") {
    const [pg] = await db.select({ id: schema.pages.id }).from(schema.pages).where(eq(schema.pages.id, parentId));
    if (!pg) deny("That page no longer exists");
  } else deny("Files can be attached to tasks, requests and pages");
}

export async function addAttachment(input: { parentType: "task" | "request" | "page"; parentId: string; url: string; pathname: string; name: string; contentType?: string; size: number }) {
  const me = await requireUser();
  await canAttach(me, input.parentType, input.parentId);
  const u = new URL(input.url);
  // only files this app uploaded into its own folder for this item
  if (u.protocol !== "https:" || !BLOB_HOST.test(u.hostname) || !input.pathname.startsWith(`niyyah/${input.parentType}/${input.parentId}/`)) deny("That file didn't come from this app's storage");
  await db.insert(schema.attachments).values({
    parentType: input.parentType, parentId: input.parentId, url: input.url, pathname: input.pathname.slice(0, 500),
    name: input.name.slice(0, 255), contentType: input.contentType?.slice(0, 120) ?? null, size: Math.max(0, Math.floor(input.size)), uploaderId: me.id,
  });
  refresh();
}

export async function deleteAttachment(id: string) {
  const me = await requireUser();
  const [a] = await db.select().from(schema.attachments).where(eq(schema.attachments.id, id));
  if (!a) return;
  if (me.role !== "admin" && a.uploaderId !== me.id) deny("Only the person who uploaded it or an admin can remove this file");
  // into the bin for 30 days; the nightly backup removes it for good after that
  await db.update(schema.attachments).set({ deletedAt: new Date(), deletedById: me.id }).where(eq(schema.attachments.id, id));
  await audit(me.id, "attachment.deleted", a.name);
  refresh();
}

/* ---------------- backups (admin) ---------------- */

export async function backupNow() {
  const me = await requireAdmin();
  const r = await runBackup("manual");
  await audit(me.id, r.ok ? "backup.manual" : "backup.failed", r.ok ? r.pathname : r.error);
  refresh();
  return r.ok ? { ok: true } : { error: `Backup failed: ${r.error}` };
}

export async function restoreAttachment(id: string) {
  const me = await requireAdmin();
  await db.update(schema.attachments).set({ deletedAt: null, deletedById: null }).where(eq(schema.attachments.id, id));
  await audit(me.id, "attachment.restored", id);
  refresh();
}

/* ---------------- notifications ---------------- */

/** Only real browser push services, so the server never sends requests to an address someone made up. */
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /^web\.push\.apple\.com$/, /\.notify\.windows\.com$/, /^push\.services\.mozilla\.com$/];
const subInput = z.object({ endpoint: z.string().url().max(1000).refine((u) => { try { const x = new URL(u); return x.protocol === "https:" && PUSH_HOSTS.some((h) => h.test(x.hostname)); } catch { return false; } }, "Not a browser push service"), keys: z.object({ p256dh: z.string().min(10), auth: z.string().min(5) }) });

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

/** Clears notifications already read, or a single one. */
export async function clearNotifications(id?: string) {
  const me = await requireUser();
  if (id) await db.delete(notifications).where(and(eq(notifications.id, id), eq(notifications.userId, me.id)));
  else await db.delete(notifications).where(and(eq(notifications.userId, me.id), sql`${notifications.readAt} is not null`));
  refresh();
}

/** Deletes an archived page for good, with its versions and comments. Admins only. */
export async function deletePageForever(id: string) {
  const me = await requireAdmin();
  const [p] = await db.select().from(schema.pages).where(eq(schema.pages.id, id));
  if (!p) return;
  if (!p.archived) deny("Archive the page first");
  const kids = await db.select({ id: schema.pages.id }).from(schema.pages).where(eq(schema.pages.parentId, id));
  for (const k of kids) await db.update(schema.pages).set({ parentId: p.parentId }).where(eq(schema.pages.id, k.id));
  await db.delete(schema.pageVersions).where(eq(schema.pageVersions.pageId, id));
  await db.delete(comments).where(and(eq(comments.parentType, "page"), eq(comments.parentId, id)));
  await db.delete(schema.pages).where(eq(schema.pages.id, id));
  await audit(me.id, "page.deleted", p.title);
  refresh();
}

export async function markRead(id: string) {
  const me = await requireUser();
  await db.update(notifications).set({ readAt: sql`now()` }).where(and(eq(notifications.id, id), eq(notifications.userId, me.id)));
  refresh();
}
