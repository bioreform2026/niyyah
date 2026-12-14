"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import clsx from "clsx";
import { Check, ChevronRight, ChevronsDownUp, ChevronsUpDown, Target } from "lucide-react";
import { toggleTask } from "@/lib/actions";
import { ACCENTS, krP, objP, overallP, taskP, type GObj, type GTask } from "@/lib/goal-math";
import { Avatar, ProgressRing, toast } from "./ui";
import { buzz } from "@/lib/native";

type Person = { id: string; name: string; color: string };


const pct = (v: number) => `${Math.round(v * 100)}%`;
const fmt = (k: { metric: string; unit: string | null }, v: number) => {
  const n = Number.isInteger(v) ? v.toLocaleString("en-IN") : v.toLocaleString("en-IN", { maximumFractionDigits: 1 });
  return k.metric === "percent" ? `${n}%` : k.metric === "currency" ? `${k.unit || "₹"}${n}` : k.unit ? `${n} ${k.unit}` : n;
};

export function GoalsMap({ initial, team, meId, expected, quarter }: { initial: GObj[]; team: Person[]; meId: string; expected: number; quarter: string }) {
  const [objs, setObjs] = useState(initial);
  const [open, setOpen] = useState<Set<string>>(() => new Set(initial.slice(0, 2).map((o) => o.id)));
  const [mine, setMine] = useState(false);
  const [, start] = useTransition();
  const byId = useMemo(() => new Map(team.map((u) => [u.id, u])), [team]);

  const shown = mine
    ? objs.filter((o) => o.ownerId === meId || o.krs.some((k) => k.ownerId === meId || k.tasks.some((t) => t.assigneeId === meId || t.subs.some((s) => s.assigneeId === meId))))
    : objs;
  const roots = shown.filter((o) => !o.parentId || !shown.some((x) => x.id === o.parentId));
  const ordered = roots.flatMap((r) => [{ o: r, depth: 0 }, ...shown.filter((c) => c.parentId === r.id).map((c) => ({ o: c, depth: 1 }))]);
  const overall = overallP(shown);
  const allTasks = shown.flatMap((o) => o.krs.flatMap((k) => k.tasks));
  const doneTasks = allTasks.filter((t) => t.done).length;

  const flip = (id: string) => setOpen((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const everything = () => setOpen(new Set(shown.flatMap((o) => [o.id, ...o.krs.map((k) => k.id), ...o.krs.flatMap((k) => k.tasks.filter((t) => t.subs.length).map((t) => t.id))])));

  /** Tick a task or sub-task here; every ring above it moves at once, the server catches up. */
  const tick = (taskId: string, title: string) => {
    let wasDone = false;
    const apply = (os: GObj[]) => os.map((o) => ({ ...o, krs: o.krs.map((k) => ({ ...k, tasks: k.tasks.map((t) => {
      if (t.id === taskId) { wasDone = t.done; return { ...t, done: !t.done }; }
      return { ...t, subs: t.subs.map((s) => (s.id === taskId ? (wasDone = s.done, { ...s, done: !s.done }) : s)) };
    }) })) }));
    const before = objs;
    setObjs(apply(objs));
    if (!wasDone) buzz();
    start(async () => {
      try {
        const r = await toggleTask(taskId);
        if (!wasDone) toast({ text: `Done: ${title}`, action: { label: "Undo", run: async () => { setObjs((o) => apply(o)); await toggleTask(taskId); } } });
        if (r?.parentReady) toast({ text: `Every step of “${r.parentReady.title}” is done. Tick it off too?` });
      } catch (e) {
        setObjs(before);
        toast({ text: e instanceof Error ? e.message : "Couldn't change that task", tone: "error" });
      }
    });
  };

  return (
    <div>
      <section className="mb-6 flex flex-wrap items-center gap-6 rounded-lg border border-line bg-surface p-5">
        <ProgressRing value={overall} size={96} stroke={8} label={`${pct(overall)} of ${quarter} goals done`} />
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-semibold text-ink-3">{quarter.replace("-", " ")}{mine ? ", your part" : ", whole team"}</p>
          <p className="text-[28px] font-semibold leading-8 text-ink">{pct(overall)} there</p>
          <p className="mt-1 text-ink-2">
            {Math.round(expected * 100)}% of the quarter has gone. {overall >= expected ? "Ahead of pace." : overall >= expected - 0.1 ? "Roughly on pace." : `${Math.round((expected - overall) * 100)} points behind pace.`}
            {allTasks.length > 0 && <> {doneTasks} of {allTasks.length} linked tasks done.</>}
          </p>
          <div className="relative mt-3 h-2 max-w-md rounded-full bg-line-2">
            <div className="h-full rounded-full bg-[#22A06B] transition-[width] duration-700" style={{ width: pct(overall) }} />
            <div className="absolute -top-1 h-4 w-0.5 rounded bg-ink-2" style={{ left: pct(expected) }} title="Where we should be by now" />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="flex rounded-md bg-line-2 p-0.5" role="radiogroup" aria-label="Whose goals">
            {[[false, "Everyone"], [true, "Mine"]].map(([v, l]) => (
              <button key={String(v)} role="radio" aria-checked={mine === v} onClick={() => setMine(v as boolean)}
                className={clsx("rounded-sm px-3 py-1 text-[13px] font-medium", mine === v ? "bg-surface text-ink shadow-[var(--shadow-raised)]" : "text-ink-2")}>{l as string}</button>
            ))}
          </div>
          <button className="btn btn-line" onClick={() => (open.size > shown.length ? setOpen(new Set()) : everything())}>
            {open.size > shown.length ? <><ChevronsDownUp size={15} /> Collapse</> : <><ChevronsUpDown size={15} /> Expand all</>}
          </button>
        </div>
      </section>

      {!ordered.length && (
        <div className="rounded-lg bg-paper px-6 py-12 text-center">
          <Target className="mx-auto mb-2 text-ink-3" />
          <p className="font-semibold">{mine ? "Nothing here is yours yet" : "No objectives this quarter"}</p>
          <p className="mt-1 text-ink-3">{mine ? "Own a key result or take a linked task and it shows up here." : <>Set one in <Link href="/okrs" className="text-forest hover:underline">OKRs</Link>, link tasks to its key results, and watch it fill.</>}</p>
        </div>
      )}

      <ol className="space-y-3">
        {ordered.map(({ o, depth }, i) => {
          const p = objP(o);
          const accent = ACCENTS[i % ACCENTS.length];
          const isOpen = open.has(o.id);
          return (
            <li key={o.id} className={clsx(depth && "ml-6 md:ml-10")}>
              <div className="overflow-hidden rounded-lg border border-line bg-surface shadow-[var(--shadow-raised)]" style={{ borderLeft: `4px solid ${accent}` }}>
                <button className="flex w-full items-center gap-4 px-4 py-3.5 text-left hover:bg-[#F8F8F8]" onClick={() => flip(o.id)} aria-expanded={isOpen}>
                  <ProgressRing value={p} size={56} stroke={6} />
                  <div className="min-w-0 flex-1">
                    {depth > 0 && <p className="text-[12px] text-ink-3">Supports the objective above</p>}
                    <p className="text-[16px] font-semibold leading-snug text-ink">{o.title}</p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-[13px] text-ink-3"><Avatar user={byId.get(o.ownerId)} size={16} />{byId.get(o.ownerId)?.name.split(" ")[0]} · {o.krs.length} key result{o.krs.length === 1 ? "" : "s"}</p>
                  </div>
                  <ChevronRight size={18} className={clsx("flex-none text-ink-3 transition-transform", isOpen && "rotate-90")} />
                </button>
                {isOpen && (
                  <ul className="relative border-t border-line-2 py-2 pl-4 pr-2">
                    {!o.krs.length && <li className="px-3 py-2 text-ink-3">No key results yet. <Link href="/okrs" className="text-forest hover:underline">Add one</Link>.</li>}
                    {o.krs.map((k) => {
                      const kp = krP(k);
                      const kOpen = open.has(k.id);
                      const done = k.tasks.filter((t) => t.done).length;
                      return (
                        <li key={k.id} className="relative pl-5 before:absolute before:bottom-0 before:left-1 before:top-0 before:w-px before:bg-line last:before:bottom-1/2">
                          <span className="absolute left-1 top-6 h-px w-3 bg-line" aria-hidden />
                          <button className="flex w-full items-center gap-3 rounded-md px-2 py-2 text-left hover:bg-line-2" onClick={() => flip(k.id)} aria-expanded={kOpen}>
                            <ProgressRing value={kp} size={36} stroke={4} />
                            <div className="min-w-0 flex-1">
                              <p className="font-medium text-ink">{k.title}</p>
                              <p className="text-[12px] text-ink-3">
                                {k.metric === "tasks" ? `${done} of ${k.tasks.length} tasks done` : `${fmt(k, k.current)} of ${fmt(k, k.target)}`}
                                {k.metric !== "tasks" && k.tasks.length > 0 && ` · ${k.tasks.length} linked task${k.tasks.length === 1 ? "" : "s"}`}
                              </p>
                            </div>
                            <Avatar user={byId.get(k.ownerId)} size={20} />
                            {k.tasks.length > 0 && <ChevronRight size={16} className={clsx("flex-none text-ink-3 transition-transform", kOpen && "rotate-90")} />}
                          </button>
                          {kOpen && (
                            <ul className="mb-2 ml-6 border-l border-line pl-3">
                              {k.tasks.map((t) => <TaskNode key={t.id} t={t} who={t.assigneeId ? byId.get(t.assigneeId) : undefined} byId={byId} open={open.has(t.id)} onFlip={() => flip(t.id)} onTick={tick} />)}
                            </ul>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function TaskNode({ t, who, byId, open, onFlip, onTick }: { t: GTask; who?: Person; byId: Map<string, Person>; open: boolean; onFlip: () => void; onTick: (id: string, title: string) => void }) {
  const p = taskP(t);
  return (
    <li>
      <div className="group flex min-h-10 items-center gap-2.5 rounded-md px-1.5 hover:bg-line-2">
        <button className="check relative before:absolute before:-inset-3 before:content-['']" data-done={t.done} onClick={() => onTick(t.id, t.title)} aria-label={t.done ? `Mark ${t.title} as not done` : `Mark ${t.title} as done`}>
          {t.done && <Check size={12} strokeWidth={3} />}
        </button>
        <Link href={`/tasks/${t.number}`} className={clsx("min-w-0 flex-1 truncate hover:underline", t.done && "text-ink-3 line-through decoration-ink-3/50")}>{t.title}</Link>
        {t.subs.length > 0 && (
          <button onClick={onFlip} className="flex items-center gap-1 rounded-sm px-1 text-[12px] text-ink-3 hover:bg-line-2" aria-expanded={open} aria-label={`${t.subs.length} sub-tasks`}>
            <ProgressRing value={p} size={18} stroke={2.5} showPct={false} />{t.subs.filter((s) => s.done).length}/{t.subs.length}
            <ChevronRight size={13} className={clsx("transition-transform", open && "rotate-90")} />
          </button>
        )}
        <Avatar user={who} size={20} />
      </div>
      {open && (
        <ul className="ml-3 border-l border-line pl-3">
          {t.subs.map((s) => (
            <li key={s.id} className="flex min-h-9 items-center gap-2.5 rounded-md px-1.5 hover:bg-line-2">
              <button className="check relative before:absolute before:-inset-3 before:content-['']" data-done={s.done} onClick={() => onTick(s.id, s.title)} aria-label={s.done ? `Mark ${s.title} as not done` : `Mark ${s.title} as done`}>
                {s.done && <Check size={12} strokeWidth={3} />}
              </button>
              <Link href={`/tasks/${s.number}`} className={clsx("min-w-0 flex-1 truncate text-[13px] hover:underline", s.done && "text-ink-3 line-through decoration-ink-3/50")}>{s.title}</Link>
              <Avatar user={s.assigneeId ? byId.get(s.assigneeId) : undefined} size={18} />
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
