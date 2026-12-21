import { Fragment } from "react";
import Link from "next/link";
import { and, eq, inArray, sql } from "drizzle-orm";
import clsx from "clsx";
import { Plus, MessageSquareMore, LifeBuoy, CornerDownRight, Lock, ChevronRight } from "lucide-react";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { parentTitles, checklistCounts, dayStreak, getKrOptions, getTeam, getToday, salahStreak, taskTallies } from "@/lib/queries";
import { addDays, dueLabel, zoned, currentBlockId, dayBlocks, fmtTime, prettyDate, quarterOf, salahTimes, todayIn, weekday } from "@/lib/time";
import { expectedFor, krProgress, quarterElapsed, health } from "@/lib/okr";
import { DayStrip } from "@/components/day-strip";
import { JamaahCall } from "@/components/jamaah-call";
import { holyDay, hijri as hijriOf, reminderFor } from "@/lib/faith";
import { Focus } from "lucide-react";
import { SalahTracker } from "@/components/salah";
import { SortableTasks } from "@/components/sortable-tasks";
import { TaskRow, type RowTask } from "@/components/task-row";
import { CloseDay } from "@/components/muhasabah";
import { Rollover } from "@/components/rollover";
import { PushNudge } from "@/components/push-toggle";
import { AskMark, Avatar, ComposeButton, ProgressBar, ProgressRing } from "@/components/ui";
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
    db.select({ kr: schema.keyResults, obj: schema.objectives.title, personal: sql<boolean>`${schema.objectives.scope} = 'personal'` }).from(schema.keyResults)
      .innerJoin(schema.objectives, eq(schema.keyResults.objectiveId, schema.objectives.id))
      .where(and(eq(schema.keyResults.ownerId, me.id), eq(schema.objectives.quarter, quarter), eq(schema.objectives.archived, false))),
  ]);
  const krIds = myKrs.map((k) => k.kr.id);
  const [steps, tallies, lastCheckins, parents] = await Promise.all([
    checklistCounts(d.myTasks.map((t) => t.id)),
    taskTallies(krIds),
    krIds.length ? db.select({ id: schema.krCheckins.keyResultId, at: sql<string>`max(${schema.krCheckins.createdAt})` })
      .from(schema.krCheckins).where(inArray(schema.krCheckins.keyResultId, krIds)).groupBy(schema.krCheckins.keyResultId) : Promise.resolve([]),
    parentTitles(d.myTasks.map((t) => t.parentId)),
  ]);
  const setup: Step[] = await gettingStarted(me);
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
    hours: t.hours, timing: !!t.timerStartedAt, timerAt: t.timerStartedAt?.toISOString() ?? null,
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

  const segs = blocks.map((b) => ({ id: b.id, label: b.label, time: fmtTime(b.start, me.timezone), start: b.start.toISOString(), end: b.end.toISOString(), open: inBlock(b.id).length }));
  const minsLeft = nextBlock ? Math.max(0, Math.round((nextBlock.start.getTime() - now.getTime()) / 60000)) : null;
  const left = minsLeft === null ? "" : minsLeft < 60 ? `${minsLeft} min` : `${Math.floor(minsLeft / 60)}h${minsLeft % 60 ? ` ${minsLeft % 60}m` : ""}`;
  const lateRows = open.filter((t) => t.dueDate && t.dueDate < today && !t.routineId);
  const setupDone = setup.every((x) => x.done);
  const holy = me.faithMode ? holyDay(today) : null;
  const ramadan = me.faithMode && hijriOf(today).m === 9;
  const remind = reminderFor(today);
  const dhuhr = blocks.find((b) => b.id === "dhuhr");
  // the next prayer that hasn't started yet, for calling jamaah (15 minutes after its time)
  const upcoming = blocks.find((b) => b.start > now) ?? blocks[curIdx];
  const jamaahAt = fmtTime(new Date(upcoming.start.getTime() + 15 * 60_000), me.timezone);

  const AnytimeGroup = () => (
    <Group id="block-anytime" title="Anytime today" note={`${anytime.length} open`}>
      <SortableTasks rows={anytime.map(toRow)} />
    </Group>
  );

  return (
    <div className="min-h-full">
    <div className="mx-auto max-w-[1160px] px-5 py-6 md:px-10 md:py-10">
      <section aria-label="Where you are in the day">
        <p className="text-[14px] text-ink-3">{greeting}<span className="mx-1.5">·</span>{greg}{me.faithMode && <span className="max-sm:hidden"><span className="mx-1.5">·</span>{hijri}</span>}</p>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
          <div className="min-w-0">
            <h1 className="flex flex-wrap items-baseline gap-x-3 text-[34px] font-semibold leading-[40px] tracking-[-0.035em] md:text-[48px] md:leading-[52px]">
              {me.faithMode ? `After ${blocks[curIdx].label}` : blocks[curIdx].label}
              {me.faithMode && blocks[curIdx].arabic && <span className="font-arabic text-[28px] font-normal text-ink-3 md:text-[34px]" lang="ar">{blocks[curIdx].arabic}</span>}
            </h1>
            <p className="mt-2 text-[17px] text-ink-2">
              {nextBlock ? <>{nextBlock.label} at {fmtTime(nextBlock.start, me.timezone)} <span className="text-ink-3">·</span> <span className="font-semibold text-ink">{left} left</span></> : "The day's last stretch"}
              {isFriday && me.faithMode && <> <span className="text-ink-3">·</span> Jumu'ah Mubarak</>}
            </p>
            {ramadan && times && <p className="mt-1.5 text-[15px] text-ink-2"><span className="font-semibold text-sky-deep">{holy?.label}</span> · Suhoor ends {fmtTime(times.fajr, me.timezone)} · Iftar {fmtTime(times.maghrib, me.timezone)}{holy?.note ? ` · ${holy.note}` : ""}</p>}
            {!ramadan && holy && <p className="mt-1.5 text-[15px] text-ink-2"><span className="font-semibold text-sky-deep">{holy.label}</span>{holy.note ? ` · ${holy.note}` : ""}</p>}
          </div>
          <div className="flex items-end gap-6">
            <div aria-label={`${doneToday.length} of ${dayTotal} done today`}>
              <p className="text-[34px] font-semibold leading-none tracking-[-0.03em] tabular-nums md:text-[40px]">{doneToday.length}<span className="text-ink-3">/{dayTotal}</span></p>
              <p className="mt-1.5 text-[13px] text-ink-3">done today</p>
            </div>
          </div>
        </div>
        <DayStrip segs={segs} now={now.toISOString()} />
        <div className="mt-6 flex flex-wrap gap-2">
          <Link href="/focus" className="btn btn-line"><Focus size={17} /> Focus mode</Link>
          <AskChip prompt="What should I focus on today?"><AskMark size={17} /> Plan my day</AskChip>
        </div>
      </section>

      <div className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-x-14 gap-y-10 lg:grid-cols-[1fr_320px]">
        <section aria-label="Your day" className="min-w-0 space-y-9">
          {dayTotal > 0 && doneToday.length >= dayTotal && open.filter((t) => t.dueDate && t.dueDate <= today).length === 0 && (
            <div className="rounded-[14px] bg-success-soft px-5 py-4">
              <div>
                <p className="font-semibold text-success">{me.faithMode ? "Alhamdulillah, everything due today is done." : "Everything due today is done."}</p>
                <p className="text-[14px] text-ink-2">{doneToday.length} finished. Pull something forward from tomorrow, or close the day.</p>
              </div>
            </div>
          )}
          {[...blocks.slice(curIdx), ...blocks.slice(0, curIdx)].map((b) => {
            const i = blocks.indexOf(b);
            const items = inBlock(b.id);
            const past = i < curIdx;
            if (past && !items.length) return null;
            if (past) {
              return (
                <details key={b.id} className="group -my-5">
                  <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 rounded-[10px] px-2 hover:bg-surface-2"><span className="font-semibold">{me.faithMode ? `After ${b.label}` : b.label}</span> <span className="text-ink-3">{items.length} still open from earlier</span><ChevronRight size={16} className="ml-auto text-ink-3 transition-transform group-open:rotate-90" /></summary>
                  <div className="rows mt-1"><SortableTasks rows={items.map(toRow)} /></div>
                </details>
              );
            }
            return (
              <Fragment key={b.id}>
                {i === curIdx + 1 && anytime.length > 0 && <AnytimeGroup />}
                <Group id={`block-${b.id}`} current={b.id === cur} past={past}
                  title={me.faithMode ? `After ${b.label}` : b.label}
                  arabic={me.faithMode ? b.arabic : undefined}
                  note={`${fmtTime(b.start, me.timezone)} to ${fmtTime(b.end, me.timezone)}`}
                  add={<ComposeButton kind="task" defaults={{ block: b.id, dueDate: today }} label={`Add to ${b.label}`} className="btn btn-quiet h-9 px-2.5 text-[14px]"><Plus size={16} /> Add</ComposeButton>}>
                  {items.length ? <SortableTasks rows={items.map(toRow)} />
                    : <p className="px-2 py-4 text-ink-3">{b.id === cur ? "Nothing planned for right now. Add the one thing that matters most." : "Nothing planned yet."}</p>}
                </Group>
              </Fragment>
            );
          })}
          {curIdx === blocks.length - 1 && anytime.length > 0 && <AnytimeGroup />}
          {overdue > 0 && <Rollover count={overdue}><SortableTasks rows={lateRows.map(toRow)} /></Rollover>}
          {doneToday.length > 0 && (
            <details className="group">
              <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-[10px] px-2 text-ink-2 hover:bg-surface-2"><ChevronRight size={16} className="text-ink-3 transition-transform group-open:rotate-90" /> {doneToday.length} done today</summary>
              <div className="mt-2">{doneToday.map((t) => <TaskRow key={t.id} t={toRow(t)} />)}</div>
            </details>
          )}
        </section>

        <aside className="space-y-10">
          {me.faithMode && (
            <figure className="rounded-[16px] bg-surface-2 px-5 py-5">
              <p className="mb-3 text-[13px] font-medium text-ink-3">Today's reminder</p>
              {remind.ar && <p className="font-arabic text-[24px] leading-[40px] text-ink" lang="ar" dir="rtl">{remind.ar}</p>}
              <blockquote className="mt-1 text-[16px] leading-6">{remind.en}</blockquote>
              <figcaption className="mt-2 text-[13px] text-ink-3">{remind.ref}</figcaption>
            </figure>
          )}
          {me.faithMode && isFriday && dhuhr && (
            <section className="rounded-[16px] border border-line px-5 py-4">
              <p className="text-[17px] font-semibold">Jumu'ah at {fmtTime(dhuhr.start, me.timezone)}</p>
              <p className="mt-1 text-ink-2">Wrap up by {fmtTime(new Date(dhuhr.start.getTime() - 30 * 60_000), me.timezone)}. Reminders wait until after the khutbah.</p>
              <ul className="mt-3 space-y-1.5 text-[15px] text-ink-2">
                <li>· Ghusl and your best clothes</li><li>· Read Surah al-Kahf</li><li>· Send salawat on the Prophet ﷺ</li><li>· Make du'a in the last hour before Maghrib</li>
              </ul>
            </section>
          )}
          {setupDone ? <PushNudge /> : <GettingStarted steps={setup} />}
          {me.faithMode && times && (
            <SalahTracker date={today} logs={todayLogs} yesterday={yesterday} yesterdayLogs={yesterdayLogs} streak={salahStreak(d.salah, today)} week={week}
              prayers={blocks.map((b) => ({ id: b.id, label: b.label === "Jumu'ah" ? "Jumu'ah" : b.label, time: fmtTime(b.start, me.timezone), started: now >= b.start }))} />
          )}
          {me.faithMode && times && <div className="-mt-6"><JamaahCall prayer={upcoming.label} time={jamaahAt} /></div>}

          <Card title="Needs you" count={d.waitingOnMe.length} href="/requests">
            {d.waitingOnMe.length ? d.waitingOnMe.map((r) => (
              <Link key={r.id} href={`/requests/${r.number}`} className="flex items-start gap-2.5 rounded-md px-2 py-2 hover:bg-line-2">
                <Avatar user={byId.get(r.fromId)} size={22} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{r.title}</p>
                  <p className="text-[13px] text-ink-3">{byId.get(r.fromId)?.name.split(" ")[0]} {r.type === "update" ? "wants an update" : "raised a ticket"}{r.dueDate && `, by ${prettyDate(r.dueDate, today).toLowerCase()}`}</p>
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

          <Card title="My OKRs" href="/goals">
            {myKrs.length ? [true, false].map((personal) => {
              const list = myKrs.filter((k) => Boolean(k.personal) === personal);
              if (!list.length) return null;
              return (
                <div key={String(personal)} className={!personal ? "mt-2 border-t border-line-2 pt-2" : undefined}>
                  <p className="flex items-center gap-1.5 px-2 pb-1 text-[13px] font-medium text-ink-3">{personal ? "My OKRs" : "Team OKRs I own a part of"}</p>
                  {list.map(({ kr, obj }) => {
                    const p = krProgress(kr, tallies.get(kr.id));
                    const h = health(p, expectedFor(quarter, kr.createdAt), kr.confidence);
                    return (
                      <Link key={kr.id} href={`/goals?view=${personal ? "mine" : "team"}#kr-${kr.id}`} className="flex items-center gap-3 rounded-md px-2 py-2 hover:bg-line-2">
                        <ProgressRing value={p} size={38} stroke={4} tone={h === "risk" ? "var(--color-urgent)" : h === "watch" ? "var(--color-high)" : undefined} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium">{kr.title}</p>
                          <p className="flex items-center gap-2 text-[13px] text-ink-3"><span className="truncate">{obj}</span>{checkinDue(kr.id, kr.metric) && <span className="flex-none rounded-full bg-dawn-soft px-2 font-medium text-warn-text">Check-in due</span>}</p>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              );
            }) : <p className="px-2 py-1 text-ink-3">You have no OKRs this quarter yet. <Link href="/goals?new=1" className="font-medium text-ink underline-offset-2 hover:underline">Set your own</Link>, or <Link href="/goals?view=team" className="font-medium text-ink underline-offset-2 hover:underline">see the team's</Link>.</p>}
          </Card>

          <CloseDay faith={me.faithMode} closed={d.closed} streak={dayStreak(d.closedDays, today)}
            stats={{ done: doneToday.length, open: open.length, salah: me.faithMode ? Object.keys(todayLogs).length : null }} />
        </aside>
      </div>
    </div>
    </div>
  );
}

function Group({ id, title, arabic, note, current, past, add, children }: { id?: string; title: string; arabic?: string; note?: string; current?: boolean; past?: boolean; add?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section id={id} className={clsx("scroll-mt-24", past && "opacity-70")} aria-label={title}>
      <div className="flex min-h-10 items-center gap-2.5 border-b border-line pb-2">
        {current && <span className="h-2 w-2 flex-none rounded-full bg-sky-deep" aria-hidden />}
        <h2 className="text-[19px] font-semibold tracking-[-0.02em]">{title}</h2>
        {current && <span className="text-[13px] font-semibold text-sky-deep">Now</span>}
        {arabic && <span className="hidden font-arabic text-[17px] text-ink-3 sm:inline" lang="ar">{arabic}</span>}
        {note && <span className="hidden text-[14px] text-ink-3 sm:inline">{note}</span>}
        <span className="ml-auto">{add}</span>
      </div>
      <div className="rows">{children}</div>
    </section>
  );
}

function Card({ title, count, href, children }: { title: string; count?: number; href?: string; children: React.ReactNode }) {
  return (
    <section>
      <div className="flex items-center justify-between border-b border-line pb-2">
        <h2 className="text-[17px] font-semibold tracking-[-0.015em]">{title}{count ? <span className="ml-2 font-normal text-ink-3">{count}</span> : null}</h2>
        {href && <Link href={href} className="text-[14px] font-medium text-ink-2 hover:text-ink">See all</Link>}
      </div>
      <div className="pt-2">{children}</div>
    </section>
  );
}
