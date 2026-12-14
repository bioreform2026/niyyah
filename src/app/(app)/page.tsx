import Link from "next/link";
import { and, eq, inArray, sql } from "drizzle-orm";
import clsx from "clsx";
import { Plus, MessageSquareMore, LifeBuoy, CornerDownRight } from "lucide-react";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { parentTitles, checklistCounts, dayStreak, getKrOptions, getTeam, getToday, salahStreak, taskTallies } from "@/lib/queries";
import { addDays, dueLabel, currentBlockId, dayBlocks, fmtTime, prettyDate, quarterOf, salahTimes, todayIn, weekday } from "@/lib/time";
import { krProgress, quarterElapsed, health } from "@/lib/okr";
import { DayArc } from "@/components/day-arc";
import { SalahTracker } from "@/components/salah";
import { TaskRow, type RowTask } from "@/components/task-row";
import { CloseDay } from "@/components/muhasabah";
import { Rollover } from "@/components/rollover";
import { PushNudge } from "@/components/push-toggle";
import { Avatar, ComposeButton, ProgressBar, ProgressRing } from "@/components/ui";
import { goalTree } from "@/lib/goals";
import { objP, ACCENTS } from "@/lib/goal-math";
import { Sparkles, Orbit, PartyPopper } from "lucide-react";
import { AskChip } from "@/components/ask-chip";
import { GettingStarted, type Step } from "@/components/getting-started";
import { gettingStarted } from "@/lib/onboarding";
import type { Prayer, SalahStatus, Task } from "@/db/schema";

export const metadata = { title: "Today" };

export default async function TodayPage() {
  const me = await requireUser();
  const quarter = quarterOf(todayIn(me.timezone));
  // one round of reads, then one more for the counts that depend on them
  const [d, team, krOpts, myKrs] = await Promise.all([
    getToday(me), getTeam(), getKrOptions(),
    db.select({ kr: schema.keyResults, obj: schema.objectives.title }).from(schema.keyResults)
      .innerJoin(schema.objectives, eq(schema.keyResults.objectiveId, schema.objectives.id))
      .where(and(eq(schema.keyResults.ownerId, me.id), eq(schema.objectives.quarter, quarter), eq(schema.objectives.archived, false))),
  ]);
  const krIds = myKrs.map((k) => k.kr.id);
  const [steps, tallies, lastCheckins, parents, tree] = await Promise.all([
    checklistCounts(d.myTasks.map((t) => t.id)),
    taskTallies(krIds),
    krIds.length ? db.select({ id: schema.krCheckins.keyResultId, at: sql<string>`max(${schema.krCheckins.createdAt})` })
      .from(schema.krCheckins).where(inArray(schema.krCheckins.keyResultId, krIds)).groupBy(schema.krCheckins.keyResultId) : Promise.resolve([]),
    parentTitles(d.myTasks.map((t) => t.parentId)),
    goalTree(quarter),
  ]);
  const setup: Step[] = await gettingStarted(me);
  // goals this person is part of: owns it, owns a key result, or has work linked to it
  const myGoals = tree.map((o, i) => ({ o, i, p: objP(o) })).filter(({ o }) => o.ownerId === me.id || o.krs.some((k) => k.ownerId === me.id || k.tasks.some((t) => t.assigneeId === me.id || t.subs.some((x) => x.assigneeId === me.id)))).slice(0, 4);
  const { today } = d;
  const blocks = dayBlocks(me, today);
  const now = new Date();
  const cur = currentBlockId(blocks, now);
  const curIdx = blocks.findIndex((b) => b.id === cur);
  const nextBlock = blocks[curIdx + 1];
  const byId = new Map(team.map((u) => [u.id, u]));
  const krName = new Map(krOpts.map((k) => [k.id, k.title]));

  const toRow = (t: Task): RowTask => ({
    id: t.id, number: t.number, title: t.title, status: t.status, priority: t.priority,
    kr: t.keyResultId ? krName.get(t.keyResultId) : null,
    dueLabel: t.dueDate && t.dueDate < today ? prettyDate(t.dueDate, today) : t.dueDate === today && t.dueTime ? dueLabel(t.dueDate, t.dueTime, today) : null,
    overdue: !!t.dueDate && t.dueDate < today,
    assignee: byId.get(t.creatorId), showAssignee: t.creatorId !== me.id, repeat: !!t.routineId, checklist: steps.get(t.id),
    meta: t.parentId && parents.get(t.parentId) ? `in ${parents.get(t.parentId)}` : null,
  });
  const open = d.myTasks.filter((t) => t.status !== "done");
  const doneToday = d.myTasks.filter((t) => t.status === "done");
  const dayTotal = doneToday.length + d.myTasks.filter((t) => t.status !== "done" && (!t.dueDate || t.dueDate <= today)).length;
  const overdue = open.filter((t) => t.dueDate && t.dueDate < today && !t.routineId).length;
  const anytime = open.filter((t) => !t.block);
  const inBlock = (b: Prayer) => open.filter((t) => t.block === b);

  // salah
  const todayLogs: Partial<Record<Prayer, SalahStatus>> = {};
  const yesterdayLogs: Partial<Record<Prayer, SalahStatus>> = {};
  const yesterday = addDays(today, -1);
  for (const l of d.salah) {
    if (l.date === today) todayLogs[l.prayer as Prayer] = l.status as SalahStatus;
    if (l.date === yesterday) yesterdayLogs[l.prayer as Prayer] = l.status as SalahStatus;
  }
  const times = me.faithMode ? salahTimes(me, today) : null;
  const week = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(today, i - 6);
    return { date, label: "SMTWTFS"[weekday(date)], count: d.salah.filter((l) => l.date === date).length, isToday: date === today };
  });

  const lastAt = new Map(lastCheckins.map((l) => [l.id, new Date(l.at).getTime()]));
  const checkinDue = (id: string, metric: string) => metric !== "tasks" && (lastAt.get(id) ?? 0) < Date.now() - 7 * 864e5;
  const expected = quarterElapsed(quarter);

  const hijri = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", { day: "numeric", month: "long", year: "numeric", timeZone: me.timezone }).format(now).replace(/ AH$/, "");
  const greg = new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: me.timezone }).format(now);
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: me.timezone }).format(now));
  const first = me.name.split(" ")[0];
  const greeting = me.faithMode ? `Assalamu alaikum, ${first}` : `${hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening"}, ${first}`;
  const isFriday = weekday(today) === 5;

  const arcBlocks = blocks.map((b) => ({ id: b.id, label: b.label, arabic: b.arabic, start: b.start.toISOString(), end: b.end.toISOString(), time: fmtTime(b.start, me.timezone) }));

  return (
    <div className="min-h-full">
    <div className="mx-auto max-w-[1180px] px-5 py-7 md:px-8">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-ink-3">{greg}{me.faithMode && <span className="ml-2 text-ink-3/80">{hijri}</span>}</p>
          <h1 className="text-[28px] font-semibold leading-8 tracking-[-0.01em]">{greeting}</h1>
          <p className="mt-1 text-ink-2">
            {me.faithMode
              ? <>You're between {blocks[curIdx].label} and {nextBlock ? `${nextBlock.label} at ${fmtTime(nextBlock.start, me.timezone)}` : "Fajr"}.{isFriday && " Jumu'ah Mubarak."}</>
              : <>It's {blocks[curIdx].label.toLowerCase()}. {open.length ? `${open.length} thing${open.length === 1 ? "" : "s"} on your plate.` : "Your plate is clear."}</>}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <ComposeButton kind="task" defaults={{ block: cur, dueDate: today }} className="btn btn-primary"><Plus size={15} /> Add task</ComposeButton>
            <ComposeButton kind="request" defaults={{ reqType: "update" }} className="btn btn-line"><MessageSquareMore size={15} /> Ask for update</ComposeButton>
            <AskChip prompt="What should I focus on today?"><Sparkles size={15} /> Plan my day</AskChip>
          </div>
        </div>
        <div className="card flex w-full items-center gap-4 px-4 py-3 sm:w-auto">
          <ProgressRing value={dayTotal ? doneToday.length / dayTotal : 0} size={64} stroke={7} label={`${doneToday.length} of ${dayTotal} done today`} />
          <div>
            <p className="text-[13px] font-semibold text-ink-3">Today</p>
            <p className="text-[22px] font-semibold leading-7 tabular-nums text-ink">{doneToday.length}<span className="text-ink-3">/{dayTotal}</span></p>
            <p className="text-[12px] text-ink-3">{dayTotal === 0 ? "Nothing due yet" : doneToday.length >= dayTotal ? "All done" : `${dayTotal - doneToday.length} to go`}</p>
          </div>
        </div>
      </header>

      <DayArc blocks={arcBlocks} faith={me.faithMode} sunrise={times?.sunrise.toISOString()} />

      {myGoals.length > 0 && (
        <section aria-labelledby="goals-h" className="mt-6">
          <div className="mb-2 flex items-center justify-between">
            <h2 id="goals-h" className="text-[15px] font-semibold">Your goals this quarter</h2>
            <Link href="/goals" className="flex items-center gap-1 text-xs text-ink-3 hover:text-forest"><Orbit size={13} /> Goals map</Link>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {myGoals.map(({ o, i, p }) => (
              <Link key={o.id} href="/goals" className="flex items-center gap-3 rounded-lg border border-line bg-surface p-3 shadow-[var(--shadow-raised)] transition-shadow hover:shadow-[var(--shadow-overlay)]" style={{ borderTop: `3px solid ${ACCENTS[i % ACCENTS.length]}` }}>
                <ProgressRing value={p} size={48} stroke={5} />
                <div className="min-w-0">
                  <p className="line-clamp-2 text-[14px] font-medium leading-snug text-ink">{o.title}</p>
                  <p className="mt-0.5 text-[12px] text-ink-3">{o.krs.length} key result{o.krs.length === 1 ? "" : "s"}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      <div className="mt-7 grid grid-cols-[minmax(0,1fr)] gap-7 lg:grid-cols-[1fr_340px]">
        <section aria-label="Your day" className="min-w-0 space-y-6">
          <GettingStarted steps={setup} />
          <PushNudge />
          {dayTotal > 0 && doneToday.length >= dayTotal && open.filter((t) => t.dueDate && t.dueDate <= today).length === 0 && (
            <div className="flex items-center gap-4 rounded-lg border border-[#B3DF72] bg-[#EFFFD6] px-4 py-3.5">
              <PartyPopper size={22} className="flex-none text-[#4C6B1F]" />
              <div>
                <p className="font-semibold text-[#37471F]">{me.faithMode ? "Alhamdulillah, everything due today is done." : "Everything due today is done."}</p>
                <p className="text-[13px] text-[#4C6B1F]">{doneToday.length} finished. Pull something forward from tomorrow, or close the day.</p>
              </div>
            </div>
          )}
          {overdue > 0 && <Rollover count={overdue} />}
          {anytime.length > 0 && (
            <Group title="Anytime today" note={`${anytime.length} open`}>
              {anytime.map((t) => <TaskRow key={t.id} t={toRow(t)} />)}
            </Group>
          )}
          {blocks.map((b, i) => {
            const items = inBlock(b.id);
            const past = i < curIdx;
            if (past && !items.length) return null;
            return (
              <Group key={b.id} current={b.id === cur} past={past}
                title={me.faithMode ? `After ${b.label}` : b.label}
                arabic={me.faithMode ? b.arabic : undefined}
                note={`${fmtTime(b.start, me.timezone)} to ${fmtTime(b.end, me.timezone)}`}
                add={<ComposeButton kind="task" defaults={{ block: b.id, dueDate: today }} label={`Add to ${b.label}`}><Plus size={14} /> Add</ComposeButton>}>
                {items.length ? items.map((t) => <TaskRow key={t.id} t={toRow(t)} />)
                  : <p className="px-2 py-2 text-ink-3">{b.id === cur ? "Nothing planned for this part of the day. Add the one thing that matters most." : "Nothing planned yet."}</p>}
              </Group>
            );
          })}
          {doneToday.length > 0 && (
            <details className="group">
              <summary className="cursor-pointer list-none px-2 text-ink-3 hover:text-ink-2"><span className="group-open:hidden">Show</span><span className="hidden group-open:inline">Hide</span> {doneToday.length} done today</summary>
              <div className="mt-2">{doneToday.map((t) => <TaskRow key={t.id} t={toRow(t)} />)}</div>
            </details>
          )}
        </section>

        <aside className="space-y-4">
          {me.faithMode && times && (
            <SalahTracker date={today} logs={todayLogs} yesterday={yesterday} yesterdayLogs={yesterdayLogs} streak={salahStreak(d.salah, today)} week={week}
              prayers={blocks.map((b) => ({ id: b.id, label: b.label === "Jumu'ah" ? "Jumu'ah" : b.label, time: fmtTime(b.start, me.timezone), started: now >= b.start }))} />
          )}

          <Card title="Waiting on you" count={d.waitingOnMe.length} href="/requests">
            {d.waitingOnMe.length ? d.waitingOnMe.map((r) => (
              <Link key={r.id} href={`/requests/${r.number}`} className="flex items-start gap-2.5 rounded-md px-2 py-2 hover:bg-line-2">
                <Avatar user={byId.get(r.fromId)} size={22} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{r.title}</p>
                  <p className="text-xs text-ink-3">{byId.get(r.fromId)?.name.split(" ")[0]} {r.type === "update" ? "wants an update" : "raised a ticket"}{r.dueDate && `, by ${prettyDate(r.dueDate, today).toLowerCase()}`}</p>
                </div>
                {r.type === "ticket" ? <LifeBuoy size={14} className="mt-1 text-ink-3" /> : <MessageSquareMore size={14} className="mt-1 text-ink-3" />}
              </Link>
            )) : <p className="px-2 py-1 text-ink-3">No one is waiting on you.</p>}
            {d.answeredForMe.length > 0 && (
              <div className="mt-2 border-t border-line-2 pt-2">
                {d.answeredForMe.map((r) => (
                  <Link key={r.id} href={`/requests/${r.number}`} className="flex items-center gap-2 rounded-md px-2 py-1.5 text-ink-2 hover:bg-line-2">
                    <CornerDownRight size={14} className="text-forest" /><span className="truncate"><b className="font-medium text-ink">{byId.get(r.toId)?.name.split(" ")[0]}</b> replied: {r.title}</span>
                  </Link>
                ))}
              </div>
            )}
          </Card>

          <Card title={`Your key results, ${quarter.replace("-", " ")}`} href="/okrs">
            {myKrs.length ? myKrs.map(({ kr, obj }) => {
              const p = krProgress(kr, tallies.get(kr.id));
              const h = health(p, expected, kr.confidence);
              return (
                <Link key={kr.id} href={`/okrs#kr-${kr.id}`} className="block rounded-md px-2 py-2 hover:bg-line-2">
                  <div className="mb-1.5 flex items-baseline justify-between gap-2">
                    <p className="truncate">{kr.title}</p>
                    <span className={clsx("flex-none text-xs font-medium", h === "risk" ? "text-urgent" : h === "watch" ? "text-high" : "text-forest")}>{Math.round(p * 100)}%</span>
                  </div>
                  <ProgressBar value={p} expected={expected} tone={h === "risk" ? "urgent" : h === "watch" ? "high" : "forest"} />
                  <p className="mt-1 flex items-center gap-2 text-xs text-ink-3"><span className="truncate">{obj}</span>{checkinDue(kr.id, kr.metric) && <span className="flex-none rounded bg-dawn-soft px-1.5 font-medium text-warn-text">Check-in due</span>}</p>
                </Link>
              );
            }) : <p className="px-2 py-1 text-ink-3">You don't own a key result this quarter. <Link href="/okrs" className="text-forest underline-offset-2 hover:underline">Open OKRs</Link></p>}
          </Card>

          <CloseDay faith={me.faithMode} closed={d.closed} streak={dayStreak(d.closedDays, today)}
            stats={{ done: doneToday.length, open: open.length, salah: me.faithMode ? Object.keys(todayLogs).length : null }} />
        </aside>
      </div>
    </div>
    </div>
  );
}

function Group({ title, arabic, note, current, past, add, children }: { title: string; arabic?: string; note?: string; current?: boolean; past?: boolean; add?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className={clsx("relative overflow-hidden rounded-lg border bg-surface shadow-[var(--shadow-raised)]", current ? "border-[#8FD1B7]" : "border-line", past && "opacity-75")}>
      <div className={clsx("flex items-center gap-2 border-b px-3 py-2", current ? "border-[#C5E9DA] bg-[#F2FAF6]" : "border-line-2")}>
        {current && <span className="h-2 w-2 rounded-full bg-dawn shadow-[0_0_0_3px_#F6ECD8]" aria-label="Now" />}
        <h2 className={clsx("text-[15px] font-semibold", current && "text-ink")}>{title}</h2>
        {arabic && <span className="font-arabic text-base text-ink-3" lang="ar">{arabic}</span>}
        {note && <span className="text-xs text-ink-3">{note}</span>}
        <span className="ml-auto">{add}</span>
      </div>
      <div className="p-1">{children}</div>
    </div>
  );
}

function Card({ title, count, href, children }: { title: string; count?: number; href?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-line bg-surface p-2">
      <div className="flex items-center justify-between px-2 pb-1 pt-1.5">
        <h2 className="text-[15px] font-semibold">{title}{count ? <span className="ml-1.5 text-ink-3">{count}</span> : null}</h2>
        {href && <Link href={href} className="text-xs text-ink-3 hover:text-forest">View all</Link>}
      </div>
      {children}
    </section>
  );
}
