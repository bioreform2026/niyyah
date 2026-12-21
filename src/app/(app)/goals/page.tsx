import { SectionTabs } from "@/components/section-tabs";
import { Target } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import Link from "next/link";
import { Suspense } from "react";
import clsx from "clsx";
import { Clock, Plus } from "lucide-react";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { getOkrs, getQuarters, getTeam } from "@/lib/queries";
import { okrView, viewParam, viewWhere } from "@/lib/okr-view";
import { GoalScope } from "@/components/goal-scope";
import { Explain } from "@/components/guide";
import { canEditKr, canEditObjective, canEditTask } from "@/lib/perm";
import { fmtHours } from "@/lib/time";
import { expectedFor, fmtMetric, health, krProgress, objectiveProgress, overallProgress, quarterElapsed } from "@/lib/okr";
import { prettyDate, todayIn, dueLabel } from "@/lib/time";
import { Avatar, ComposeButton, Empty, ProgressBar, ProgressRing } from "@/components/ui";
import { TaskRow } from "@/components/task-row";
import { AddKeyResult, CheckIn, DeleteKr, EditKeyResult, EditObjective, NewObjective, RestoreObjective } from "@/components/okr-client";

export const metadata = { title: "Goals" };

const HEALTH = {
  done: { label: "Achieved", cls: "text-forest" },
  track: { label: "On track", cls: "text-forest" },
  watch: { label: "Needs attention", cls: "text-high" },
  risk: { label: "At risk", cls: "text-urgent" },
};

export default async function GoalsPage({ searchParams }: { searchParams: Promise<{ q?: string; view?: string }> }) {
  const sp = await searchParams;
  const me = await requireUser();
  const { current, all } = await getQuarters(me);
  const quarter = sp.q && /^\d{4}-Q[1-4]$/.test(sp.q) ? sp.q : current;
  const team = await getTeam();
  const view = okrView(me, team, sp.view);
  const v = viewParam(view);
  const personal = view.scope === "personal";
  const { objs, krs, tallies, linked, checkins } = await getOkrs(quarter, viewWhere(view));
  const byId = new Map(team.map((u) => [u.id, u]));
  const totalHours = [...tallies.values()].reduce((a, t) => a + (t.hours ?? 0), 0);
  const archived = await db.select().from(schema.objectives).where(and(eq(schema.objectives.quarter, quarter), eq(schema.objectives.archived, true), viewWhere(view)));
  const expected = quarterElapsed(quarter);
  const today = todayIn(me.timezone);
  const week = Math.min(13, Math.max(1, Math.ceil(expected * 13)));

  const krStats = krs.map((k) => {
    const p = krProgress(k, tallies.get(k.id));
    return { k, p, h: health(p, expectedFor(quarter, k.createdAt), k.confidence) };
  });
  // supporting objectives sit directly under the objective they support
  const roots = objs.filter((o) => !o.parentId || !objs.some((x) => x.id === o.parentId));
  const ordered = roots.flatMap((r) => [{ o: r, depth: 0 }, ...objs.filter((c) => c.parentId === r.id).map((c) => ({ o: c, depth: 1 }))]);
  const objPct = new Map(objs.map((o) => [o.id, objectiveProgress(krStats.filter((s) => s.k.objectiveId === o.id).map((s) => ({ p: s.p, weight: s.k.weight })))]));
  const overall = overallProgress(objs.filter((o) => krStats.some((s) => s.k.objectiveId === o.id)).map((o) => objPct.get(o.id)!));
  const counts = { track: krStats.filter((s) => s.h === "track" || s.h === "done").length, watch: krStats.filter((s) => s.h === "watch").length, risk: krStats.filter((s) => s.h === "risk").length };

  return (
    <div className="mx-auto max-w-[1160px] px-5 py-6 md:px-10 md:py-10">
      <SectionTabs section="goals" current="/goals" />
      <PageHeader hideTitle title="Objectives and key results" icon={<Target />} tone="indigo"
        sub={<>Each <Explain term="objective">objective</Explain> has 2 to 4 <Explain term="kr">key results</Explain> that prove it. Owners <Explain term="checkin">check in</Explain> weekly; linked tasks fill progress on their own.</>}
        guide={{ id: "okrs", scene: "goals", steps: [
          { title: "Write the objective", text: "One sentence anyone on the team understands. Give it one owner." },
          { title: "Add 2 to 4 key results", text: "Each one measurable: a number from and to, a percentage, money, or a set of linked tasks." },
          { title: "Check in every week", text: "Update the number and how confident you are. Niyyah flags what's slipping." },
        ] }}
        actions={<>
          <div className="flex flex-wrap gap-1">
            {all.map((q) => (
              <Link key={q} href={`/goals?q=${q}&view=${v}`} className={clsx("chip", q === quarter && "chip-on")}>{q.replace("-", " ")}</Link>
            ))}
          </div>
          {(view.scope === "team" || view.mine) && (
            <Suspense><NewObjective quarter={quarter} team={team} meId={me.id} personal={personal} ownerId={personal ? view.ownerId : me.id} admin={me.role === "admin"} parents={personal ? [] : objs.map((o) => ({ id: o.id, title: o.title }))} /></Suspense>
          )}
        </>} />

      <div className="mb-10 mt-2"><GoalScope base="/goals" quarter={quarter} view={v} people={me.role === "admin" ? team.filter((u) => u.id !== me.id).map((u) => ({ id: u.id, name: u.name })) : undefined} /></div>

      {krStats.length > 0 && (
        <section className="mb-12 grid gap-6 border-b border-line pb-8 sm:grid-cols-[1.4fr_1fr] sm:items-center" aria-label="Quarter summary">
          <div className="flex items-start gap-4">
          <p className="flex-none text-[44px] font-semibold leading-none tracking-[-0.04em] tabular-nums md:text-[56px]">{Math.round(overall * 100)}<span className="text-[0.5em] text-ink-3">%</span></p>
          <div className="min-w-0 flex-1">
            <p className="text-ink-2">{personal ? (view.mine ? "Your OKRs are" : `${view.ownerName.split(" ")[0]}'s OKRs are`) : "The team's OKRs are"} {Math.round(overall * 100)}% done, {expected >= 1 ? "and the quarter is over." : `week ${week} of 13.`}</p>
            <div className="mt-3"><ProgressBar value={overall} expected={Math.min(1, expected)} /></div>
            {totalHours > 0 && <p className="mt-2 flex items-center gap-1.5 text-[13px] text-ink-2"><Clock size={13} /> {fmtHours(totalHours)} spent on {personal ? "these goals" : "team goals"} this quarter</p>}
            <p className="mt-2 text-[13px] text-ink-3"><Explain term="pace">The tick</Explain> shows where {personal ? "you" : "we"} should be by today. Each objective counts equally; key results count by their weight.{personal && " Your own OKRs are counted on their own, never mixed into the team's number."}</p>
          </div>
          </div>
          <div className="flex items-center gap-6 sm:justify-end">
            <Stat n={counts.track} label="on track" cls="text-forest" />
            <Stat n={counts.watch} label="need attention" cls="text-high" />
            <Stat n={counts.risk} label="at risk" cls="text-urgent" />
          </div>
        </section>
      )}

      {!objs.length ? (
        <Empty scene="goals" title={personal ? (view.mine ? `You have no OKRs of your own for ${quarter.replace("-", " ")} yet` : `${view.ownerName.split(" ")[0]} has no OKRs of their own for ${quarter.replace("-", " ")} yet`) : `No team OKRs for ${quarter.replace("-", " ")} yet`}>
          {personal ? <>Your own OKRs are the results you're individually responsible for this quarter, like “10 new hotel accounts” for sales or “Line 2 running at 5 t/day” for the factory. Add one with <b className="font-semibold text-ink">New objective for me</b>. Shared goals live under Team OKRs.</> : "Team OKRs are the shared goals several people work on together. Start with the two or three outcomes that would make this quarter a win."}
        </Empty>
      ) : (
        <div className="space-y-14">
          {ordered.map(({ o, depth }, oi) => {
            const mine = krStats.filter((s) => s.k.objectiveId === o.id);
            const op = objPct.get(o.id) ?? 0;
            return (
              <section key={o.id} id={`o-${o.id}`} aria-labelledby={`oh-${o.id}`} className={depth ? "ml-6 border-l-2 border-line pl-5" : ""}>
                <div className="mb-3 flex flex-wrap items-start gap-3">
                  <ProgressRing value={op} size={52} stroke={5} label={`Objective ${oi + 1}: ${Math.round(op * 100)}%`} />
                  <div className="min-w-0 flex-1">
                    <h2 id={`oh-${o.id}`} className="text-[22px] font-semibold leading-7 tracking-[-0.025em]">{o.title}</h2>
                    {o.parentId && objs.find((x) => x.id === o.parentId) && <p className="mt-0.5 text-[13px] text-ink-3">Supports <a href={`#o-${o.parentId}`} className="text-forest hover:underline">{objs.find((x) => x.id === o.parentId)!.title}</a></p>}
                    {o.description && <p className="mt-0.5 text-ink-2">{o.description}</p>}
                    {o.niyyah && <p className="mt-2 border-l-2 border-sky-deep pl-3 text-[15px] text-ink-2"><span className="mr-1.5 text-[13px] text-ink-3">{me.faithMode ? "Niyyah" : "Intention"}</span>{o.niyyah}</p>}
                    <p className="mt-1 flex items-center gap-1.5 text-[13px] text-ink-3"><Avatar user={byId.get(o.ownerId)} size={18} /> {byId.get(o.ownerId)?.name} · {mine.length} key result{mine.length === 1 ? "" : "s"}</p>
                  </div>
                  {canEditObjective(me, o) && <EditObjective o={o} team={team} canDelete parents={personal ? [] : objs.filter((x) => !x.parentId).map((x) => ({ id: x.id, title: x.title }))} />}
                </div>
                <div className="rows border-t border-line">
                  {mine.map(({ k, p, h }, ki) => {
                    const tasks = linked.filter((t) => t.keyResultId === k.id);
                    const tally = tallies.get(k.id);
                    return (
                      <div key={k.id} id={`kr-${k.id}`} className="group scroll-mt-24">
                        <div className="grid gap-3 py-4 md:grid-cols-[1fr_200px_auto] md:items-center md:gap-6">
                          <div className="flex min-w-0 items-start gap-3">
                            <ProgressRing value={p} size={36} stroke={4} tone={h === "risk" ? "var(--color-urgent)" : h === "watch" ? "var(--color-high)" : undefined} label={`Key result ${ki + 1}: ${Math.round(p * 100)}%`} />
                            <div className="min-w-0">
                              <p className="font-medium">{k.title}</p>
                              <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[13px] text-ink-3">
                                <Avatar user={byId.get(k.ownerId)} size={18} />
                                {k.metric === "tasks"
                                  ? `${tally?.done ?? 0} of ${tally?.total ?? 0} linked tasks done`
                                  : k.metric === "milestone" ? `${fmtMetric(k, k.currentValue)} · ${k.confidence}/10 sure`
                                  : `Now ${fmtMetric(k, k.currentValue)} · aiming for ${fmtMetric(k, k.targetValue)} · ${k.confidence}/10 sure`}
                                {(tally?.hours ?? 0) > 0 && <span className="ml-2 flex items-center gap-1"><Clock size={12} /> {fmtHours(tally!.hours!)} spent</span>}
                                {(k.weight ?? 1) !== 1 && <span className="ml-2 rounded bg-line-2 px-1.5">counts {k.weight}×</span>}
                              </p>
                            </div>
                          </div>
                          <div>
                            <div className="mb-1 flex justify-between text-[13px]"><span className={HEALTH[h].cls}>{HEALTH[h].label}</span><span className="font-medium">{Math.round(p * 100)}%</span></div>
                            <ProgressBar value={p} expected={expectedFor(quarter, k.createdAt)} tone={h === "risk" ? "urgent" : h === "watch" ? "high" : "forest"} />
                          </div>
                          <div className="flex items-center gap-1 md:w-[220px] md:justify-end">
                            {canEditKr(me, k, o) && <CheckIn kr={k} />}
                            <ComposeButton kind="task" defaults={{ keyResultId: k.id, assigneeId: k.ownerId }} label="Add task to this key result" className="btn btn-quiet h-9 px-2.5 text-[14px]"><Plus size={15} /> Task</ComposeButton>
                            {canEditKr(me, k, o) && <EditKeyResult kr={k} team={team} history={checkins.filter((c) => c.keyResultId === k.id).slice(0, 20).map((c) => ({ id: c.id, value: c.value, confidence: c.confidence, note: c.note, createdAt: c.createdAt.toISOString(), by: byId.get(c.userId)?.name.split(" ")[0] }))} />}
                            {canEditKr(me, k, o) && <DeleteKr id={k.id} />}
                          </div>
                        </div>
                        {tasks.length > 0 && (
                          <details open={tasks.length <= 4} className="pb-3 pl-12">
                            <summary className="flex min-h-9 cursor-pointer items-center text-[14px] text-ink-3 hover:text-ink-2">{tasks.length} linked task{tasks.length === 1 ? "" : "s"}, {tasks.filter((t) => t.status === "done").length} done</summary>
                            <div className="pl-2">
                              {tasks.map((t) => <TaskRow key={t.id} t={{ id: t.id, number: t.number, title: t.title, status: t.status, priority: t.priority, assignee: t.assigneeId ? byId.get(t.assigneeId) : null, showAssignee: true, dueLabel: dueLabel(t.dueDate, t.dueTime, today), overdue: !!t.dueDate && t.dueDate < today, readOnly: !canEditTask(me, t), hours: t.hours, timerAt: t.timerStartedAt?.toISOString() ?? null }} />)}
                            </div>
                          </details>
                        )}
                      </div>
                    );
                  })}
                  {canEditObjective(me, o) && <div className="py-2"><AddKeyResult objectiveId={o.id} team={team} meId={me.id} fixedOwner={o.scope === "personal" ? o.ownerId : undefined} /></div>}
                </div>
              </section>
            );
          })}
        </div>
      )}
      <Archived items={archived} meId={me.id} />
    </div>
  );
}

function Archived({ items, meId }: { items: { id: string; title: string; ownerId: string; creatorId: string | null }[]; meId: string }) {
  if (!items.length) return null;
  return (
    <details className="mt-10">
      <summary className="cursor-pointer text-ink-3 hover:text-ink-2">{items.length} archived objective{items.length === 1 ? "" : "s"}</summary>
      <ul className="mt-2 space-y-1">
        {items.map((o) => <li key={o.id} className="flex items-center gap-3 rounded-md border border-line bg-surface px-3 py-2"><span className="flex-1 text-ink-2">{o.title}</span>{canEditObjective({ id: meId }, o) && <RestoreObjective id={o.id} />}</li>)}
      </ul>
    </details>
  );
}

function Stat({ n, label, cls }: { n: number; label: string; cls: string }) {
  return <div><p className={clsx("text-[24px] font-semibold leading-none tabular-nums", cls)}>{n}</p><p className="mt-1 text-[13px] text-ink-3">{label}</p></div>;
}
