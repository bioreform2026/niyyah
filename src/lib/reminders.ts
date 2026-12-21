import "server-only";
import { and, eq, gt, lte, ne, or, isNull, desc } from "drizzle-orm";
import { db, schema } from "@/db";
import type { User } from "@/db/schema";
import { addDays, dayBlocks, dueLabel, todayIn, zoned } from "./time";

/**
 * Everything a phone or an open tab should remind this person about over the next week,
 * already worked out, so the app only has to schedule what it's given.
 */
export type Nudge = { id: number; at: string; title: string; body: string; url: string; kind: "task" | "morning" | "evening" | "block" };

const id31 = (s: string) => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) % 900_000_000; };
const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;

export async function nudgesFor(u: User, days = 7): Promise<Nudge[]> {
  const now = new Date();
  const today = todayIn(u.timezone);
  const until = new Date(now.getTime() + days * 86400_000);
  const open = await db.select({ id: schema.tasks.id, number: schema.tasks.number, title: schema.tasks.title, dueDate: schema.tasks.dueDate, dueTime: schema.tasks.dueTime, remindAt: schema.tasks.remindAt, block: schema.tasks.block, priority: schema.tasks.priority })
    .from(schema.tasks)
    .where(and(eq(schema.tasks.assigneeId, u.id), ne(schema.tasks.status, "done"), or(isNull(schema.tasks.dueDate), lte(schema.tasks.dueDate, addDays(today, days)))));

  const out: Nudge[] = [];
  // the minutes right after each adhan are for salah: reminders that would land then wait until it's over
  // (Jumu'ah gets longer, for the khutbah)
  const salahWindows = u.faithMode ? Array.from({ length: days + 1 }, (_, i) => dayBlocks(u, addDays(today, i))).flat()
    .map((b) => ({ label: b.label, from: b.start.getTime(), to: b.start.getTime() + (b.label === "Jumu'ah" ? 60 : 20) * 60_000 })) : [];
  // 1. tasks with a time
  for (const t of open) {
    if (!t.remindAt || t.remindAt < new Date(now.getTime() - 60_000) || t.remindAt > until) continue;
    const w = salahWindows.find((x) => t.remindAt!.getTime() >= x.from && t.remindAt!.getTime() < x.to);
    if (w) t.remindAt = new Date(w.to);
    const dueAt = t.dueDate && t.dueTime ? zoned(t.dueDate, t.dueTime, u.timezone) : null;
    const due = dueAt && Math.abs(dueAt.getTime() - t.remindAt.getTime()) < 60_000 ? "now" : dueAt && dueAt > t.remindAt ? `at ${dueLabel(t.dueDate, t.dueTime, todayIn(u.timezone, t.remindAt))}` : dueLabel(t.dueDate, t.dueTime, todayIn(u.timezone, t.remindAt));
    out.push({ id: id31(t.id + t.remindAt.toISOString()), at: t.remindAt.toISOString(), kind: "task", url: `/tasks/${t.number}`,
      title: t.title, body: (t.priority === "urgent" || t.priority === "high" ? `${t.priority === "urgent" ? "Urgent" : "High priority"} · due ${due}` : `Due ${due}`) + (w ? ` · held until after ${w.label}` : "") });
  }
  // 2. per day: morning plan, after-prayer (or part-of-day) batches, evening close
  for (let i = 0; i < days; i++) {
    const date = addDays(today, i);
    const dueThatDay = open.filter((t) => t.dueDate === date || (i === 0 && t.dueDate && t.dueDate < today));
    const morning = zoned(date, u.morningAt, u.timezone);
    if (morning > now) {
      const first = dueThatDay.sort((a, b) => (a.dueTime ?? "99").localeCompare(b.dueTime ?? "99"))[0];
      out.push({ id: 900_000_000 + i * 10 + 1, at: morning.toISOString(), kind: "morning", url: "/",
        title: u.faithMode ? "Bismillah, here's your day" : "Your day",
        body: dueThatDay.length ? `${plural(dueThatDay.length, "task")} due${first ? `. First up: ${first.title}` : ""}` : "Nothing due yet. Take a minute to plan the day." });
    }
    for (const b of dayBlocks(u, date)) {
      const batch = dueThatDay.filter((t) => t.block === b.id && !t.dueTime);
      const at = new Date(b.start.getTime() + (u.faithMode ? 20 : 0) * 60_000); // after the prayer, not during it
      if (!batch.length || at <= now) continue;
      out.push({ id: 900_000_000 + i * 10 + 2 + ["fajr", "dhuhr", "asr", "maghrib", "isha"].indexOf(b.id), at: at.toISOString(), kind: "block", url: "/",
        title: u.faithMode ? `After ${b.label}` : b.label, body: batch.length === 1 ? batch[0].title : `${plural(batch.length, "task")}: ${batch.slice(0, 2).map((t) => t.title).join(", ")}${batch.length > 2 ? "…" : ""}` });
    }
    const evening = zoned(date, u.eveningAt, u.timezone);
    if (evening > now) {
      out.push({ id: 900_000_000 + i * 10 + 9, at: evening.toISOString(), kind: "evening", url: u.faithMode ? "/?close=1" : "/",
        title: u.faithMode ? "Muhasabah: close your day" : "Close your day",
        body: i === 0 && dueThatDay.length ? `${plural(dueThatDay.length, "task")} still open. Tick off what's done, move the rest.` : "Tick off what's done and move the rest to tomorrow." });
    }
  }
  return out.sort((a, b) => a.at.localeCompare(b.at)).slice(0, 60); // Android allows ~64 scheduled alarms per app
}

/** Inbox items newer than a moment, for the phone's background check. */
export async function inboxSince(userId: string, since: Date) {
  return db.select({ id: schema.notifications.id, text: schema.notifications.text, href: schema.notifications.href, createdAt: schema.notifications.createdAt })
    .from(schema.notifications)
    .where(and(eq(schema.notifications.userId, userId), gt(schema.notifications.createdAt, since), isNull(schema.notifications.readAt)))
    .orderBy(desc(schema.notifications.createdAt)).limit(10);
}

