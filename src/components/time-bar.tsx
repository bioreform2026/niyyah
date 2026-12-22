"use client";

import { useEffect, useState, useTransition } from "react";
import clsx from "clsx";
import { Play, Square, Timer, Pencil } from "lucide-react";
import { logHours, startTimer, stopTimer, updateTask } from "@/lib/actions";
import { fmtHours } from "@/lib/time";
import { isFaith, toast } from "./ui";
import { LogTimeDialog, TimeLog, type Entry } from "./log-time";

const clock = (ms: number) => { const s = Math.floor(ms / 1000); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return `${h ? `${h}:` : ""}${String(m).padStart(h ? 2 : 1, "0")}:${String(x).padStart(2, "0")}`; };
const parse = (v: string) => {
  const t = v.trim().toLowerCase().replace(",", ".");
  const hm = t.match(/^(?:(\d+(?:\.\d+)?)\s*h)?\s*(?:(\d+)\s*m)?$/);
  if (hm && (hm[1] || hm[2])) return (Number(hm[1] ?? 0) + Number(hm[2] ?? 0) / 60);
  const num = Number(t); return Number.isFinite(num) ? num : NaN;
};

/**
 * Time on a task, in one strip: what's been spent, what was expected, a timer you can start and
 * stop, and quick buttons for time you forgot to track. Type "1h 30m" or "1.5" anywhere.
 */
export function TimeBar({ id, title, entries = [], hours: h0, estimate: e0, startedAt, subHours, canEdit }: { id: string; title: string; entries?: Entry[]; hours: number; estimate: number | null; startedAt: string | null; subHours: number; canEdit: boolean }) {
  const [logging, setLogging] = useState(false);
  const [hours, setHours] = useState(h0);
  const [estimate, setEstimate] = useState(e0);
  const [running, setRunning] = useState<number | null>(startedAt ? new Date(startedAt).getTime() : null);
  const [now, setNow] = useState(Date.now());
  const [edit, setEdit] = useState<null | "spent" | "estimate">(null);
  const [draft, setDraft] = useState("");
  const [, start] = useTransition();
  useEffect(() => { setHours(h0); setEstimate(e0); setRunning(startedAt ? new Date(startedAt).getTime() : null); }, [h0, e0, startedAt]);
  useEffect(() => { if (!running) return; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [running]);

  const live = running ? (now - running) / 3_600_000 : 0;
  const total = hours + live + subHours;
  const pct = estimate ? Math.min(1, total / estimate) : 0;
  const over = !!estimate && total > estimate;

  const add = (x: number) => { setHours((v) => v + x); start(async () => { const r = await logHours(id, { add: x }); setHours(r.hours); toast({ text: `${fmtHours(x)} added` }); }); };
  const toggle = () => {
    if (running) { setRunning(null); start(async () => { const r = await stopTimer(id); setHours(r.hours); toast({ text: `Timer stopped. ${fmtHours(r.hours)} spent in all` }); }); }
    else { setRunning(Date.now()); setNow(Date.now()); toast({ text: isFaith() ? "Bismillah. Timer started" : "Timer started" }); start(async () => { await startTimer(id); }); }
  };
  const save = () => {
    const v = parse(draft); const which = edit; setEdit(null);
    if (draft.trim() === "" && which === "estimate") { setEstimate(null); start(async () => { await updateTask(id, { estimate: null }); }); return; }
    if (!Number.isFinite(v) || v < 0) return toast({ text: "Try something like 1h 30m or 1.5", tone: "error" });
    if (which === "spent") { setHours(v); start(async () => { const r = await logHours(id, { total: v }); setHours(r.hours); }); }
    else { setEstimate(v); start(async () => { await updateTask(id, { estimate: v }); }); }
  };

  return (
    <section aria-label="Time" className="mt-6 rounded-[14px] bg-surface-2 p-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="min-w-[120px]">
          <p className="text-[13px] text-ink-3">Time spent</p>
          {edit === "spent" ? (
            <input autoFocus className="field mt-1 h-10 min-h-10 w-32 bg-surface" value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={save} onKeyDown={(e) => { if (e.key === "Enter") save(); if (e.key === "Escape") setEdit(null); }} aria-label="Total time spent, like 1h 30m" placeholder="1h 30m" />
          ) : (
            <button type="button" disabled={!canEdit} onClick={() => { setDraft(fmtHours(hours)); setEdit("spent"); }} className="group flex items-baseline gap-2 text-left" title="Type over the total">
              <span className={clsx("text-[26px] font-semibold tracking-[-0.03em] tabular-nums", running && "text-sky-deep")}>{running ? clock((hours + live) * 3_600_000) : fmtHours(hours)}</span>
              {canEdit && <Pencil size={14} className="text-ink-3 can-hover:opacity-0 group-hover:opacity-100" />}
            </button>
          )}
        </div>
        <div className="min-w-[120px]">
          <p className="text-[13px] text-ink-3">Expected</p>
          {edit === "estimate" ? (
            <input autoFocus className="field mt-1 h-10 min-h-10 w-32 bg-surface" value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={save} onKeyDown={(e) => { if (e.key === "Enter") save(); if (e.key === "Escape") setEdit(null); }} aria-label="Expected time, like 2h" placeholder="2h" />
          ) : (
            <button type="button" disabled={!canEdit} onClick={() => { setDraft(estimate ? fmtHours(estimate) : ""); setEdit("estimate"); }} className="text-left">
              <span className={clsx("text-[26px] font-semibold tracking-[-0.03em] tabular-nums", !estimate && "text-ink-3")}>{estimate ? fmtHours(estimate) : canEdit ? "Set" : "None"}</span>
            </button>
          )}
        </div>
        {canEdit && (
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <button type="button" className="btn btn-quiet h-10 bg-surface px-3 text-[14px]" onClick={() => setLogging(true)}>Log minutes</button>
            {([[0.25, "+15m"], [0.5, "+30m"], [1, "+1h"]] as const).map(([x, l]) => <button key={l} type="button" className="btn btn-quiet hidden h-10 bg-surface px-3 text-[14px] sm:inline-flex" onClick={() => add(x)}>{l}</button>)}
            <button type="button" onClick={toggle} className={clsx("btn h-10", running ? "bg-urgent text-white hover:brightness-95" : "btn-primary")}>
              {running ? <><Square size={15} fill="currentColor" /> Stop</> : <><Play size={15} fill="currentColor" /> Start timer</>}
            </button>
          </div>
        )}
      </div>
      {estimate ? (
        <div className="mt-4">
          <div className="h-1.5 overflow-hidden rounded-full bg-line"><div className={clsx("h-full rounded-full transition-[width] duration-500", over ? "bg-warn-text" : "bg-ink")} style={{ width: `${pct * 100}%` }} /></div>
          <p className="mt-1.5 text-[13px] text-ink-3">{over ? `${fmtHours(total - estimate)} over what was expected` : `${fmtHours(Math.max(0, estimate - total))} left of ${fmtHours(estimate)}`}{subHours > 0 && ` · includes ${fmtHours(subHours)} in sub-tasks`}</p>
        </div>
      ) : (
        <p className="mt-3 flex items-center gap-1.5 text-[13px] text-ink-3"><Timer size={13} /> {subHours > 0 ? `Plus ${fmtHours(subHours)} in sub-tasks. ` : ""}Start the timer when you begin, or log minutes you've already spent, today or on an earlier day. Time adds up on the goal this task is linked to.</p>
      )}
      <TimeLog taskId={id} title={title} entries={entries} canEdit={canEdit} />
      <LogTimeDialog open={logging} onClose={() => setLogging(false)} taskId={id} title={title} onSaved={(h) => setHours(h)} />
    </section>
  );
}
