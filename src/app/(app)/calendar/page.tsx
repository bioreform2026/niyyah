import { SectionTabs } from "@/components/section-tabs";
import { CalendarDays } from "lucide-react";
import Link from "next/link";
import { and, eq, gte, lt, ne, or, sql, type SQL } from "drizzle-orm";
import clsx from "clsx";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { getTeam } from "@/lib/queries";
import { addDays, todayIn, weekday } from "@/lib/time";
import { PageHeader } from "@/components/page-header";
import { hijri, holyDay } from "@/lib/faith";
import { CalendarGrid, type CalItem } from "@/components/calendar-grid";

export const metadata = { title: "Calendar" };

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ m?: string; who?: string }> }) {
  const sp = await searchParams;
  const me = await requireUser();
  const today = todayIn(me.timezone);
  const month = sp.m && /^\d{4}-\d{2}$/.test(sp.m) ? sp.m : today.slice(0, 7);
  const [y, m] = month.split("-").map(Number);
  const first = `${month}-01`;
  const next = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7);
  const prev = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7);
  const gridStart = addDays(first, -((weekday(first) + 6) % 7)); // Monday on or before the 1st
  const days = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  const who = sp.who === "all" ? "all" : "me";
  const T = schema.tasks;
  const where: SQL[] = [gte(T.dueDate, days[0]), lt(T.dueDate, addDays(days[41], 1))];
  if (who === "me") where.push(eq(T.assigneeId, me.id));
  const [tasks, reqs, team] = await Promise.all([
    db.select({ id: T.id, number: T.number, title: T.title, status: T.status, dueDate: T.dueDate, priority: T.priority, assigneeId: T.assigneeId, routineId: T.routineId }).from(T).where(and(...where)),
    db.select({ id: schema.requests.id, number: schema.requests.number, title: schema.requests.title, dueDate: schema.requests.dueDate, status: schema.requests.status })
      .from(schema.requests).where(and(gte(schema.requests.dueDate, days[0]), lt(schema.requests.dueDate, addDays(days[41], 1)), who === "me" ? eq(schema.requests.toId, me.id) : sql`true`, ne(schema.requests.status, "closed"))),
    getTeam(),
  ]);
  const byId = new Map(team.map((u) => [u.id, u]));
  const items: CalItem[] = [
    ...tasks.filter((t) => !t.routineId).map((t) => ({ id: t.id, kind: "task" as const, date: t.dueDate!, title: t.title, href: `/tasks/${t.number}`, done: t.status === "done", urgent: t.priority === "urgent" || t.priority === "high", who: t.assigneeId ? byId.get(t.assigneeId) : undefined, movable: true })),
    ...reqs.map((r) => ({ id: r.id, kind: "request" as const, date: r.dueDate!, title: r.title, href: `/requests/${r.number}`, done: false, urgent: false, movable: false })),
  ];
  const label = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, 1)));

  return (
    <div className="mx-auto max-w-[1160px] px-5 py-6 md:px-10 md:py-10">
      <SectionTabs section="tasks" current="/calendar" />
      <PageHeader hideTitle title="Calendar" icon={<CalendarDays />} tone="teal" sub="Due dates for tasks and requests. Drag a task to another day to reschedule it."
        actions={<>
          <div className="flex rounded-sm bg-line-2 p-0.5" role="tablist" aria-label="Whose work">
            {(["me", "all"] as const).map((w) => <Link key={w} role="tab" aria-selected={who === w} href={`/calendar?m=${month}&who=${w}`} className={clsx("rounded-sm px-3 py-1 text-[13px] font-medium", who === w ? "bg-surface text-ink shadow-[var(--shadow-raised)]" : "text-ink-2")}>{w === "me" ? "Mine" : "Everyone"}</Link>)}
          </div>
          <Link href={`/calendar?m=${prev}&who=${who}`} className="btn btn-line h-8 w-8 px-0" aria-label="Previous month"><ChevronLeft size={16} /></Link>
          <Link href={`/calendar?who=${who}`} className="btn btn-line">Today</Link>
          <Link href={`/calendar?m=${next}&who=${who}`} className="btn btn-line h-8 w-8 px-0" aria-label="Next month"><ChevronRight size={16} /></Link>
        </>} />
      <h2 className="mb-3 text-[20px]">{label}</h2>
      <CalendarGrid days={days} month={month} today={today} items={items}
        islamic={me.faithMode ? Object.fromEntries(days.map((d) => { const h = hijri(d); return [d, { h: h.d === 1 ? `1 ${h.month}` : String(h.d), day: holyDay(d) ?? undefined }]; })) : undefined} />
      {me.faithMode && <p className="mt-3 text-[13px] text-ink-3">Hijri dates follow the Umm al-Qura calendar; local moon sighting can differ by a day.</p>}
    </div>
  );
}
