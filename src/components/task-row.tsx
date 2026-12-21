"use client";

import Link from "next/link";
import { useOptimistic, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { AlarmClock, Check, Repeat, Target } from "lucide-react";
import { snoozeTask, toggleTask } from "@/lib/actions";
import { Avatar, Menu, MenuItem, PriorityIcon, ProgressRing, toast } from "./ui";
import { updateTask } from "@/lib/actions";
import { buzz } from "@/lib/native";

export type RowTask = {
  id: string; number: number; title: string; status: "todo" | "doing" | "done"; priority: string;
  dueLabel?: string | null; overdue?: boolean; kr?: string | null; assignee?: { name: string; color: string } | null; showAssignee?: boolean; meta?: string | null; repeat?: boolean; checklist?: { done: number; total: number } | null;
  /** someone else's task: you can open it, but not tick, snooze or swipe it */
  readOnly?: boolean;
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
    if (next) toast({ text: `Done: ${t.title}`, action: { label: "Undo", run: () => toggleTask(t.id).then(() => router.refresh()) } });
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
    <div className="relative overflow-hidden rounded-sm">
      {/* what the swipe reveals */}
      <div aria-hidden className={clsx("absolute inset-0 flex items-center px-4 text-[13px] font-semibold text-white", dx > 0 ? "justify-start bg-success-bold" : "justify-end bg-[#0A6B52]", dx === 0 && "hidden")}>
        {dx > 0 ? <><Check size={16} className="mr-1.5" />{done ? "Not done" : "Done"}</> : <>Snooze<AlarmClock size={16} className="ml-1.5" /></>}
      </div>
      <div
        className={clsx("group relative flex min-h-11 items-center gap-3 bg-surface px-2 py-1.5 hover:bg-[#F6F9F7] md:min-h-10", done && "text-ink-3", dx === 0 && "transition-transform duration-150")}
        style={{ transform: dx ? `translateX(${dx}px)` : undefined }}
        onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd} onTouchCancel={() => { setDx(0); touch.current = null; }}>
        <button className="check before:absolute before:-inset-3 before:content-[''] relative" data-done={done} aria-label={done ? "Mark as not done" : "Mark as done"} disabled={t.readOnly} title={t.readOnly ? "Only the person who made it or the person doing it can tick this" : undefined} onClick={toggle}>
          {done && <Check size={12} strokeWidth={3} />}
        </button>
        <Link href={`/tasks/${t.number}`} className="flex min-w-0 flex-1 items-center gap-2">
          <span className={clsx("truncate transition-colors", done && "line-through decoration-ink-3/50")}>{t.title}</span>
          {t.repeat && <Repeat size={12} className="flex-none text-ink-3" aria-label="Routine" />}
          {t.status === "doing" && !done && <span className="lozenge lz-inprogress flex-none">In progress</span>}
        </Link>
        <div className="flex flex-none items-center gap-2.5 text-xs text-ink-3">
          {t.checklist && t.checklist.total > 0 && (
            <span className="flex items-center gap-1 tabular-nums" title={`${t.checklist.done} of ${t.checklist.total} steps done`}>
              <ProgressRing value={t.checklist.done / t.checklist.total} size={16} stroke={2.5} showPct={false} />
              <span className={clsx(t.checklist.done === t.checklist.total && "text-[#1F6B47]")}>{t.checklist.done}/{t.checklist.total}</span>
            </span>
          )}
          {t.meta && <span className="hidden sm:inline">{t.meta}</span>}
          {t.kr && <span className="hidden max-w-44 items-center gap-1 truncate rounded-sm bg-line-2 px-1.5 leading-5 text-ink-2 md:inline-flex" title={t.kr}><Target size={11} className="flex-none text-forest" /><span className="truncate">{t.kr}</span></span>}
          {t.dueLabel && <span className={clsx(t.overdue && !done && "font-medium text-urgent")}>{t.dueLabel}</span>}
          {t.priority !== "normal" && <PriorityIcon p={t.priority} />}
          {t.showAssignee && <Avatar user={t.assignee} size={20} />}
          {!done && !t.readOnly && (
            <div className="hidden md:block">
              <Menu label="Snooze" trigger={({ toggle: open }) => (
                <button className="btn btn-quiet h-6 w-6 px-0 opacity-0 focus:opacity-100 group-hover:opacity-100" aria-label="Snooze" title="Snooze" onClick={open}><AlarmClock size={14} /></button>
              )}>
                {(close) => SNOOZE.map(([k, l]) => <MenuItem key={k} onClick={() => { close(); snooze(k); }}>{l}</MenuItem>)}
              </Menu>
            </div>
          )}
          <span className="hidden w-12 text-right text-ink-3/80 lg:inline">BR-{t.number}</span>
        </div>
      </div>
      {tray && (
        <div className="flex gap-1.5 overflow-x-auto bg-[#E1F3EC] px-2 py-2" role="group" aria-label="Snooze until">
          {SNOOZE.map(([k, l]) => <button key={k} className="chip" onClick={() => snooze(k)}>{l}</button>)}
          <button className="chip" onClick={() => setTray(false)}>Cancel</button>
        </div>
      )}
    </div>
  );
}
