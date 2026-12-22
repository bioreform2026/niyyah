"use client";
import { isFaith } from "./ui";
import { fmtHours } from "@/lib/time";

import Link from "next/link";
import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { AlarmClock, Check, Clock, Pencil, Play, Plus, Repeat, Square, Target, Timer } from "lucide-react";
import { logHours, snoozeTask, startTimer, stopTimer, toggleTask } from "@/lib/actions";
import { Avatar, Menu, MenuItem, PriorityIcon, ProgressRing, toast } from "./ui";
import { updateTask } from "@/lib/actions";
import { buzz } from "@/lib/native";
import { LogTimeDialog } from "./log-time";

export type RowTask = {
  id: string; number: number; title: string; status: "todo" | "doing" | "done"; priority: string;
  dueLabel?: string | null; overdue?: boolean; kr?: string | null; assignee?: { name: string; color: string } | null; showAssignee?: boolean; meta?: string | null; repeat?: boolean; checklist?: { done: number; total: number } | null;
  /** someone else's task: you can open it, but not tick, snooze or swipe it */
  readOnly?: boolean;
  /** hours logged, and whether a timer is running on it */
  hours?: number;
  timing?: boolean;
  /** when the running timer started */
  timerAt?: string | null;
};

const SNOOZE = [["1h", "In an hour"], ["3h", "In 3 hours"], ["tonight", "Tonight, 9 pm"], ["tomorrow", "Tomorrow"], ["nextweek", "Next Monday"]] as const;
type Preset = (typeof SNOOZE)[number][0];
const SWIPE = 72; // px a finger must travel before letting go counts

export function TaskRow({ t }: { t: RowTask }) {
  const router = useRouter();
  const [done, setDone] = useOptimistic(t.status === "done");
  const [, start] = useTransition();
  const [dx, setDx] = useState(0);
  const [tray, setTray] = useState(false);
  const touch = useRef<{ x: number; y: number; lock?: "x" | "y" } | null>(null);

  const toggle = () => start(async () => {
    const next = !done;
    setDone(next);
    if (next) buzz();
    const r = await toggleTask(t.id);
    if (next) toast({ text: `${isFaith() ? "Alhamdulillah. " : ""}Done: ${t.title}`, action: { label: "Undo", run: () => toggleTask(t.id).then(() => router.refresh()) } });
    if (r?.parentReady) toast({ text: `That was the last step of “${r.parentReady.title}”. Close it too?`, action: { label: "Mark done", run: () => updateTask(r.parentReady!.id, { status: "done" }).then(() => router.refresh()) } });
  });
  const snooze = (p: Preset) => start(async () => {
    setTray(false);
    await snoozeTask(t.id, p);
    toast({ text: `Snoozed to ${SNOOZE.find((s) => s[0] === p)![1].toLowerCase()}` });
  });

  // phones: swipe right to finish, swipe left for snooze
  const onTouchStart = (e: React.TouchEvent) => { if (t.readOnly) return; const p = e.touches[0]; touch.current = { x: p.clientX, y: p.clientY }; };
  const onTouchMove = (e: React.TouchEvent) => {
    const s = touch.current; if (!s) return;
    const p = e.touches[0]; const ddx = p.clientX - s.x; const ddy = p.clientY - s.y;
    if (!s.lock) { if (Math.abs(ddx) < 8 && Math.abs(ddy) < 8) return; s.lock = Math.abs(ddx) > Math.abs(ddy) ? "x" : "y"; }
    if (s.lock === "x") setDx(Math.max(-120, Math.min(120, ddx)));
  };
  const onTouchEnd = () => {
    if (dx > SWIPE) toggle();
    else if (dx < -SWIPE && !done) { setTray(true); buzz(); }
    setDx(0); touch.current = null;
  };

  return (
    <div className="relative overflow-hidden rounded-[10px]">
      {/* what the swipe reveals */}
      <div aria-hidden className={clsx("absolute inset-0 flex items-center rounded-[10px] px-4 text-[14px] font-semibold text-white", dx > 0 ? "justify-start bg-success" : "justify-end bg-ink-2", dx === 0 && "hidden")}>
        {dx > 0 ? <><Check size={16} className="mr-1.5" />{done ? "Not done" : "Done"}</> : <>Snooze<AlarmClock size={16} className="ml-1.5" /></>}
      </div>
      <div
        className={clsx("group relative -mx-2 flex min-h-[52px] items-center gap-3.5 rounded-[10px] bg-paper px-2 py-2 text-[15px] hover:bg-surface-2", done && "text-ink-3", dx === 0 && "transition-transform duration-150")}
        style={{ transform: dx ? `translateX(${dx}px)` : undefined }}
        onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd} onTouchCancel={() => { setDx(0); touch.current = null; }}>
        <button className="check before:absolute before:-inset-3 before:content-[''] relative" data-done={done} data-doing={t.status === "doing" && !done} aria-label={done ? "Mark as not done" : "Mark as done"} disabled={t.readOnly} title={t.readOnly ? "Only the person who made it or the person doing it can tick this" : undefined} onClick={toggle}>
          {done && <Check size={12} strokeWidth={3} />}
        </button>
        <Link href={`/tasks/${t.number}`} className="flex min-w-0 flex-1 flex-col py-0.5 md:flex-row md:items-center md:gap-2">
          <span className="flex min-w-0 items-center gap-2">
            <span className={clsx("line-clamp-2 transition-colors md:truncate", done && "line-through decoration-ink-3/50")}>{t.title}</span>
            {t.repeat && <Repeat size={12} className="flex-none text-ink-3" aria-label="Routine" />}
            {t.status === "doing" && !done && <span className="sr-only">(in progress)</span>}
          </span>
          {/* phones: the details go under the title instead of squeezing it */}
          {(t.dueLabel || (t.checklist && t.checklist.total > 0) || t.meta || (t.hours ?? 0) > 0) && (
            <span className="mt-0.5 flex items-center gap-2 text-[13px] text-ink-3 md:hidden">
              {t.dueLabel && <span className={clsx(t.overdue && !done && "font-medium text-warn-text")}>{t.dueLabel}</span>}
              {t.checklist && t.checklist.total > 0 && <span className="tabular-nums">{t.checklist.done}/{t.checklist.total} steps</span>}
              {(t.hours ?? 0) > 0 && <span className="tabular-nums">{fmtHours(t.hours!)} spent</span>}
              {t.meta && <span className="truncate">{t.meta}</span>}
            </span>
          )}
        </Link>
        <div className="flex flex-none items-center gap-3 text-[14px] text-ink-3">
          {t.checklist && t.checklist.total > 0 && (
            <span className="hidden items-center gap-1 tabular-nums md:flex" title={`${t.checklist.done} of ${t.checklist.total} steps done`}>
              <ProgressRing value={t.checklist.done / t.checklist.total} size={16} stroke={2.5} showPct={false} />
              <span className={clsx(t.checklist.done === t.checklist.total && "text-success")}>{t.checklist.done}/{t.checklist.total}</span>
            </span>
          )}
          {!done && !t.readOnly ? <RowTime t={t} /> : (t.hours ?? 0) > 0 && <span className="hidden items-center gap-1 tabular-nums md:flex" title="Time spent"><Clock size={13} />{fmtHours(t.hours!)}</span>}
          {t.meta && <span className="hidden max-w-48 truncate md:inline">{t.meta}</span>}
          {t.kr && <span className="hidden max-w-44 items-center gap-1.5 truncate text-ink-3 lg:inline-flex" title={`Key result: ${t.kr}`}><Target size={13} className="flex-none" /><span className="truncate">{t.kr}</span></span>}
          {t.dueLabel && <span className={clsx("hidden md:inline", t.overdue && !done && "font-medium text-warn-text")}>{t.dueLabel}</span>}
          {t.priority !== "normal" && <PriorityIcon p={t.priority} />}
          {t.showAssignee && <Avatar user={t.assignee} size={20} />}
          {!done && !t.readOnly && (
            <div>
              <Menu label="Snooze" trigger={({ toggle: open }) => (
                <button className="btn btn-quiet h-9 w-9 px-0 can-hover:h-7 can-hover:w-7 can-hover:opacity-0 focus:opacity-100 group-hover:opacity-100" aria-label="Snooze" title="Snooze" onClick={open}><AlarmClock size={15} /></button>
              )}>
                {(close) => SNOOZE.map(([k, l]) => <MenuItem key={k} onClick={() => { close(); snooze(k); }}>{l}</MenuItem>)}
              </Menu>
            </div>
          )}
        </div>
      </div>
      {tray && (
        <div className="flex gap-1.5 overflow-x-auto bg-sage px-2 py-2" role="group" aria-label="Snooze until">
          {SNOOZE.map(([k, l]) => <button key={k} className="chip" onClick={() => snooze(k)}>{l}</button>)}
          <button className="chip" onClick={() => setTray(false)}>Cancel</button>
        </div>
      )}
    </div>
  );
}

/** Time, right beside the task: what's been spent (or a live clock), and a tap for timer and quick adds. */
function RowTime({ t }: { t: RowTask }) {
  const router = useRouter();
  const [hours, setHours] = useState(t.hours ?? 0);
  const [since, setSince] = useState<number | null>(t.timerAt ? new Date(t.timerAt).getTime() : null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { setHours(t.hours ?? 0); setSince(t.timerAt ? new Date(t.timerAt).getTime() : null); }, [t.hours, t.timerAt]);
  useEffect(() => { if (!since) return; const i = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(i); }, [since]);
  const s = since ? Math.max(0, Math.floor((now - since) / 1000)) : 0;
  const clock = `${Math.floor(s / 3600) ? `${Math.floor(s / 3600)}:` : ""}${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  const [log, setLog] = useState(false);
  const add = async (x: number) => { setHours((h) => h + x); const r = await logHours(t.id, { add: x }); setHours(r.hours); toast({ text: `${fmtHours(x)} added to ${t.title}` }); router.refresh(); };
  const toggle = async () => {
    if (since) { setSince(null); const r = await stopTimer(t.id); setHours(r.hours); toast({ text: `Timer stopped. ${fmtHours(r.hours)} on ${t.title}` }); }
    else { setSince(Date.now()); setNow(Date.now()); toast({ text: `${isFaith() ? "Bismillah. " : ""}Timer started on ${t.title}` }); await startTimer(t.id); }
    router.refresh();
  };
  return (
    <>
    <LogTimeDialog open={log} onClose={() => setLog(false)} taskId={t.id} title={t.title} onSaved={(h) => setHours(h)} />
    <Menu label="Time" trigger={({ toggle: open }) => (
      <button onClick={open} title={since ? "Timer running" : "Time on this task"} aria-label={since ? `Timer running, ${clock}` : hours ? `${fmtHours(hours)} spent. Time options` : "Time options"}
        className={clsx("flex h-9 items-center gap-1.5 rounded-[8px] px-2 tabular-nums hover:bg-surface-3",
          since ? "font-semibold text-sky-deep" : hours ? "text-ink-2" : "w-9 justify-center can-hover:opacity-0 focus:opacity-100 group-hover:opacity-100")}>
        {since ? <><span className="h-2 w-2 animate-pulse rounded-full bg-sky-deep" />{clock}</> : <><Timer size={15} />{hours > 0 && fmtHours(hours)}</>}
      </button>
    )}>
      {(close) => <>
        <MenuItem onClick={() => { close(); void toggle(); }}>{since ? <><Square size={14} fill="currentColor" className="text-urgent" /> Stop timer</> : <><Play size={14} fill="currentColor" /> Start timer</>}</MenuItem>
        <div className="my-1 border-t border-line-2" />
        {([[0.25, "Add 15 min"], [0.5, "Add 30 min"], [1, "Add 1 hour"]] as const).map(([x, l]) => <MenuItem key={l} onClick={() => { close(); void add(x); }}><Plus size={14} className="text-ink-3" /> {l}</MenuItem>)}
        <MenuItem onClick={() => { close(); setLog(true); }}><Pencil size={14} className="text-ink-3" /> Log minutes, any day…</MenuItem>
        <MenuItem href={`/tasks/${t.number}`} onClick={close}><Clock size={14} className="text-ink-3" /> See time log{hours > 0 ? ` (${fmtHours(hours)} so far)` : ""}</MenuItem>
      </>}
    </Menu>
    </>
  );
}
