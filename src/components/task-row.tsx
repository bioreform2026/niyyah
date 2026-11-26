"use client";

import Link from "next/link";
import { useOptimistic, useTransition } from "react";
import clsx from "clsx";
import { Check, Repeat, Target } from "lucide-react";
import { toggleTask } from "@/lib/actions";
import { Avatar, PriorityIcon } from "./ui";

export type RowTask = {
  id: string; number: number; title: string; status: "todo" | "doing" | "done"; priority: string;
  dueLabel?: string | null; overdue?: boolean; kr?: string | null; assignee?: { name: string; color: string } | null; showAssignee?: boolean; meta?: string | null; repeat?: boolean; checklist?: { done: number; total: number } | null;
};

export function TaskRow({ t }: { t: RowTask }) {
  const [done, setDone] = useOptimistic(t.status === "done");
  const [, start] = useTransition();
  return (
    <div className={clsx("group flex min-h-10 items-center gap-3 rounded-md px-2 py-1.5 hover:bg-line-2/70", done && "opacity-60")}>
      <button className="check" data-done={done} aria-label={done ? "Mark as not done" : "Mark as done"}
        onClick={() => start(async () => { setDone(!done); await toggleTask(t.id); })}>
        {done && <Check size={12} strokeWidth={3} />}
      </button>
      <Link href={`/tasks/${t.number}`} className="flex min-w-0 flex-1 items-center gap-2">
        <span className={clsx("truncate", done && "line-through decoration-ink-3/50")}>{t.title}</span>
        {t.repeat && <Repeat size={12} className="flex-none text-ink-3" aria-label="Routine" />}
        {t.status === "doing" && !done && <span className="flex-none rounded bg-[#E3ECF5] px-1.5 text-[11px] font-medium leading-5 text-sky">In progress</span>}
      </Link>
      <div className="flex flex-none items-center gap-2.5 text-xs text-ink-3">
        {t.checklist && t.checklist.total > 0 && <span className={clsx("tabular-nums", t.checklist.done === t.checklist.total && "text-forest")}>{t.checklist.done}/{t.checklist.total}</span>}
        {t.meta && <span className="hidden sm:inline">{t.meta}</span>}
        {t.kr && <span className="hidden max-w-44 items-center gap-1 truncate rounded border border-line px-1.5 leading-5 text-ink-2 md:inline-flex" title={t.kr}><Target size={11} className="flex-none text-forest" /><span className="truncate">{t.kr}</span></span>}
        {t.dueLabel && <span className={clsx(t.overdue && !done && "font-medium text-urgent")}>{t.dueLabel}</span>}
        {t.priority !== "normal" && <PriorityIcon p={t.priority} />}
        {t.showAssignee && <Avatar user={t.assignee} size={20} />}
        <span className="hidden w-12 text-right text-ink-3/80 lg:inline">BR-{t.number}</span>
      </div>
    </div>
  );
}
