import { SectionTabs } from "@/components/section-tabs";
import { CalendarCheck } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import Link from "next/link";
import { and, desc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import clsx from "clsx";
import { ChevronLeft, ChevronRight, Target } from "lucide-react";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { getTeam, taskTallies } from "@/lib/queries";
import { addDays, prettyDate, quarterOf, todayIn, weekday, zoned } from "@/lib/time";
import { expectedFor, health, krProgress, quarterElapsed } from "@/lib/okr";
import { Avatar, Empty, ProgressBar } from "@/components/ui";
import { CheckIn } from "@/components/okr-client";

export const metadata = { title: "Weekly review" };

export default async function ReviewPage({ searchParams }: { searchParams: Promise<{ w?: string }> }) {
  const sp = await searchParams;
  const me = await requireUser();
  const tz = me.timezone;
  const today = todayIn(tz);
  const w = Math.min(0, Math.max(-52, Number(sp.w) || 0));
  const start = addDays(addDays(today, -((weekday(today) + 6) % 7)), w * 7); // Monday
  const end = addDays(start, 7);
  const from = zoned(start, "00:00", tz), to = zoned(end, "00:00", tz);
  const T = schema.tasks;

  const quarter = quarterOf(today);
  const [team, done, openRows, reqOpen, reqDone, krs] = await Promise.all([
    getTeam(),
    db.select().from(T).where(and(eq(T.status, "done"), gte(T.completedAt, from), lt(T.completedAt, to))).orderBy(desc(T.completedAt)),
    db.select({ assigneeId: T.assigneeId, dueDate: T.dueDate, routineId: T.routineId }).from(T).where(sql`${T.status} <> 'done'`),
    db.select({ toId: schema.requests.toId, createdAt: schema.requests.createdAt }).from(schema.requests).where(eq(schema.requests.status, "open")),
    db.select({ id: schema.requests.id }).from(schema.requests).where(and(sql`${schema.requests.status} <> 'open'`, gte(schema.requests.updatedAt, from), lt(schema.requests.updatedAt, to))),
    // key results this quarter
    db.select({ kr: schema.keyResults, obj: schema.objectives.title }).from(schema.keyResults)
      .innerJoin(schema.objectives, eq(schema.keyResults.objectiveId, schema.objectives.id))
      .where(and(eq(schema.objectives.quarter, quarter), eq(schema.objectives.archived, false), eq(schema.objectives.scope, "team"))), // the weekly review covers team goals only
  ]);
  const krIds = krs.map((k) => k.kr.id);
  const [last, tallies] = await Promise.all([
    krIds.length ? db.select({ id: schema.krCheckins.keyResultId, at: sql<Date>`max(${schema.krCheckins.createdAt})` })
      .from(schema.krCheckins).where(inArray(schema.krCheckins.keyResultId, krIds)).groupBy(schema.krCheckins.keyResultId) : Promise.resolve([]),
    taskTallies(krIds),
  ]);
  const lastAt = new Map(last.map((l) => [l.id, new Date(l.at)]));
  const expected = quarterElapsed(quarter);
  const weekAgo = Date.now() - 7 * 864e5;
  const stale = krs.filter(({ kr }) => kr.metric !== "tasks" && (lastAt.get(kr.id)?.getTime() ?? 0) < weekAgo);
  const krName = new Map(krs.map((k) => [k.kr.id, k]));

  const isOverdue = (r: { dueDate: string | null; routineId: string | null }) => !!r.dueDate && r.dueDate < today && !r.routineId;
  const people = team.map((u) => ({
    u,
    done: done.filter((t) => t.assigneeId === u.id),
    open: openRows.filter((t) => t.assigneeId === u.id && !(t.routineId && t.dueDate && t.dueDate < today)).length,
    overdue: openRows.filter((t) => t.assigneeId === u.id && isOverdue(t)).length,
    waiting: reqOpen.filter((r) => r.toId === u.id).length,
  })).sort((a, b) => b.done.length - a.done.length);

  const wins = done.filter((t) => t.keyResultId && krName.has(t.keyResultId) && !t.routineId);
  const totalOverdue = openRows.filter(isOverdue).length;
  const label = w === 0 ? "This week" : w === -1 ? "Last week" : `Week of ${prettyDate(start)}`;

  return (
    <div className="mx-auto max-w-[1160px] px-5 py-6 md:px-10 md:py-10">
      <SectionTabs section="goals" current="/review" />
      <PageHeader hideTitle title="Weekly review" icon={<CalendarCheck />} tone="amber"
        sub={<>{label}: {prettyDate(start)} to {prettyDate(addDays(end, -1))}. What got done, what slipped, and how the goals moved.</>}
        guide={{ id: "review", scene: "review", steps: [
          { title: "Look back", text: "Read what each person finished and what's overdue. No status meeting needed." },
          { title: "Check the goals", text: "See which key results moved this week and which are at risk." },
          { title: "Plan the next week", text: "Move or reassign what slipped, then set next week's one or two priorities." },
        ] }}
        actions={<div className="flex items-center gap-1">
          <Link href={`/review?w=${w - 1}`} className="btn btn-line h-10 w-10 px-0" aria-label="Previous week"><ChevronLeft size={16} /></Link>
          {w < 0 && <Link href="/review" className="btn btn-line h-10">This week</Link>}
          {w < 0 && <Link href={`/review?w=${w + 1}`} className="btn btn-line h-10 w-10 px-0" aria-label="Next week"><ChevronRight size={16} /></Link>}
        </div>} />

      <section className="mb-12 grid grid-cols-2 gap-y-6 border-b border-line pb-8 md:grid-cols-4" aria-label="Summary">
        <Stat n={done.length} label="tasks done" />
        <Stat n={wins.length} label="moved a key result" tone="forest" />
        <Stat n={reqDone.length} label="requests answered" />
        <Stat n={totalOverdue} label="late right now" tone={totalOverdue ? "warn" : undefined} />
      </section>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-14 gap-y-10 lg:grid-cols-[1fr_340px]">
        <section aria-labelledby="ppl">
          <h2 id="ppl" className="border-b border-line pb-2 text-[19px] font-semibold tracking-[-0.02em]">By person</h2>
          <div>
            {people.map(({ u, done: d, open, overdue, waiting }) => (
              <details key={u.id} className="group border-b border-line-2">
                <summary className="-mx-2 flex min-h-16 cursor-pointer list-none items-center gap-3 rounded-[10px] px-2 py-3 hover:bg-surface-2">
                  <Avatar user={u} size={30} />
                  <span className="min-w-0 flex-1"><span className="block truncate font-medium">{u.name}</span><span className="block text-[13px] text-ink-3">{u.title}</span></span>
                  <span className="w-16 text-right"><b className="text-[19px] font-semibold tabular-nums text-success">{d.length}</b><span className="block text-[12px] text-ink-3">done</span></span>
                  <span className="w-14 text-right"><b className="text-[19px] font-semibold tabular-nums">{open}</b><span className="block text-[12px] text-ink-3">open</span></span>
                  <span className="w-16 text-right"><b className={clsx("text-[19px] font-semibold tabular-nums", overdue ? "text-warn-text" : "text-ink-3")}>{overdue}</b><span className="block text-[12px] text-ink-3">late</span></span>
                  <span className="hidden w-20 text-right sm:block"><b className={clsx("text-[19px] font-semibold tabular-nums", waiting ? "text-ink" : "text-ink-3")}>{waiting}</b><span className="block text-[12px] text-ink-3">asked of them</span></span>
                </summary>
                <div className="pb-3 pl-[52px]">
                  {d.length ? d.slice(0, 30).map((t) => (
                    <Link key={t.id} href={`/tasks/${t.number}`} className="flex items-center gap-2 py-1 text-ink-2 hover:text-ink">
                      <span className="h-1.5 w-1.5 flex-none rounded-full bg-success" />
                      <span className="truncate">{t.title}</span>
                      {t.keyResultId && <Target size={12} className="flex-none text-forest" aria-label="Moves a key result" />}
                    </Link>
                  )) : <p className="py-1 text-ink-3">Nothing marked done this week.</p>}
                </div>
              </details>
            ))}
          </div>
        </section>

        <aside className="space-y-10">
          <section aria-labelledby="ci">
            <h2 id="ci" className="text-[19px] font-semibold tracking-[-0.02em]">Check-ins due</h2>
            <p className="border-b border-line pb-2 text-[14px] text-ink-3">No check-in in the last 7 days.</p>
            {stale.length ? (
              <div>
                {stale.map(({ kr, obj }) => {
                  const p = krProgress(kr, tallies.get(kr.id));
                  const h = health(p, expectedFor(quarter, kr.createdAt), kr.confidence);
                  const owner = team.find((u) => u.id === kr.ownerId);
                  const at = lastAt.get(kr.id);
                  return (
                    <div key={kr.id} className="border-b border-line-2 py-3.5">
                      <div className="flex items-start gap-2">
                        <Avatar user={owner} size={20} />
                        <div className="min-w-0 flex-1">
                          <p className="font-medium leading-snug">{kr.title}</p>
                          <p className="truncate text-[13px] text-ink-3">{obj}</p>
                        </div>
                        {kr.ownerId === me.id && <CheckIn kr={kr} />}
                      </div>
                      <div className="mt-2 flex items-center gap-2">
                        <div className="flex-1"><ProgressBar value={p} expected={Math.min(1, expected)} tone={h === "risk" ? "urgent" : h === "watch" ? "high" : "forest"} /></div>
                        <span className="text-[13px] text-ink-3">{at ? `last ${prettyDate(todayIn(tz, at), today).toLowerCase()}` : "never checked in"}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : <Empty title="Every key result has a fresh check-in." />}
          </section>

          <section aria-labelledby="wins">
            <h2 id="wins" className="border-b border-line pb-2 text-[19px] font-semibold tracking-[-0.02em]">What moved the goals</h2>
            {wins.length ? (
              <ul className="space-y-2">
                {wins.map((t) => (
                  <li key={t.id} className="border-b border-line-2 py-3">
                    <Link href={`/tasks/${t.number}`} className="font-medium hover:text-forest">{t.title}</Link>
                    <p className="flex items-center gap-1 truncate text-[13px] text-ink-3"><Target size={11} className="flex-none text-forest" />{krName.get(t.keyResultId!)?.kr.title}</p>
                  </li>
                ))}
              </ul>
            ) : <Empty title="No linked tasks finished yet this week." />}
          </section>
        </aside>
      </div>
    </div>
  );
}

function Stat({ n, label, tone }: { n: number; label: string; tone?: "forest" | "warn" }) {
  return (
    <div>
      <p className={clsx("text-[40px] font-semibold leading-none tracking-[-0.04em] tabular-nums", tone === "forest" && "text-success", tone === "warn" && "text-warn-text")}>{n}</p>
      <p className="mt-2 text-[14px] text-ink-3">{label}</p>
    </div>
  );
}
