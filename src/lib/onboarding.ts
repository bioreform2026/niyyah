import "server-only";
import { and, count, eq, isNotNull, ne, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import type { User } from "@/db/schema";
import type { Step } from "@/components/getting-started";

/** The setup checklist on Today, worked out from what this person has actually done. */
export async function gettingStarted(me: User): Promise<Step[]> {
  const t = schema.tasks;
  const n = async (q: Promise<{ n: number }[]>) => (await q)[0]?.n ?? 0;
  const [mine, assigned, linked, subs, asked, push, device, requests, closed] = await Promise.all([
    n(db.select({ n: count() }).from(t).where(eq(t.creatorId, me.id))),
    n(db.select({ n: count() }).from(t).where(and(eq(t.creatorId, me.id), ne(t.assigneeId, me.id)))),
    n(db.select({ n: count() }).from(t).where(and(eq(t.creatorId, me.id), isNotNull(t.keyResultId)))),
    n(db.select({ n: count() }).from(t).where(and(eq(t.creatorId, me.id), isNotNull(t.parentId)))),
    n(db.select({ n: count() }).from(schema.auditLog).where(and(eq(schema.auditLog.actorId, me.id), eq(schema.auditLog.action, "ai.ask")))),
    n(db.select({ n: count() }).from(schema.pushSubscriptions).where(eq(schema.pushSubscriptions.userId, me.id))),
    n(db.select({ n: count() }).from(schema.sessions).where(and(eq(schema.sessions.userId, me.id), eq(schema.sessions.kind, "device"), sql`${schema.sessions.revokedAt} is null`))),
    n(db.select({ n: count() }).from(schema.requests).where(eq(schema.requests.fromId, me.id))),
    n(db.select({ n: count() }).from(schema.dayLogs).where(eq(schema.dayLogs.userId, me.id))),
  ]);
  return [
    { id: "task", title: "Add your first task", why: "One line is enough: “Call TSK tomorrow 11am”.", done: mine > 0, action: { label: "Add task", kind: "task" } },
    { id: "assign", title: "Give a task to someone", why: "Type @ and their name. They're told straight away.", done: assigned > 0, action: { label: "Assign one", kind: "assign" } },
    { id: "ask", title: "Ask for an update instead of chasing", why: "Their reply lands in your inbox, not lost in a chat.", done: requests > 0, action: { label: "Ask someone", kind: "update" } },
    { id: "goal", title: "Link work to a goal", why: "Open a task and pick its key result, so the goal's ring moves.", done: linked > 0, action: { label: "See goals", kind: "link", href: "/goals" } },
    { id: "subs", title: "Break a big task into steps", why: "Open any task and add sub-tasks. Watch its ring fill.", done: subs > 0, action: { label: "Open tasks", kind: "link", href: "/tasks" } },
    { id: "ai", title: "Try Ask Niyyah", why: "Ask what's on your plate, or list a few things to schedule.", done: asked > 0, action: { label: "Ask", kind: "ask" } },
    { id: "remind", title: "Turn on reminders", why: "Install the phone app or allow notifications, so nothing slips.", done: push + device > 0, action: { label: "Set up", kind: "link", href: "/settings" } },
    { id: "secure", title: "Turn on two-step sign-in", why: "A stolen password alone won't get anyone in.", done: !!me.mfaEnabledAt, action: { label: "Turn on", kind: "link", href: "/settings" } },
    ...(me.faithMode ? [{ id: "close", title: "Close your first day", why: "Two lines of Muhasabah at the end of the day.", done: closed > 0, action: { label: "Open Today", kind: "link" as const, href: "/#close" } }] : []),
  ];
}
