"use client";

import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import clsx from "clsx";
import { Target } from "lucide-react";
import { updateTask } from "@/lib/actions";
import { Avatar, PriorityIcon } from "./ui";
import type { RowTask } from "./task-row";

const COLS = [["todo", "To do"], ["doing", "In progress"], ["done", "Done"]] as const;

export function Board({ tasks }: { tasks: RowTask[] }) {
  const [items, move] = useOptimistic(tasks, (s, a: { id: string; status: RowTask["status"] }) => s.map((t) => (t.id === a.id ? { ...t, status: a.status } : t)));
  const [, start] = useTransition();
  const [over, setOver] = useState<string | null>(null);

  return (
    <div className="grid gap-4 md:grid-cols-3">
      {COLS.map(([status, label]) => {
        const col = items.filter((t) => t.status === status);
        return (
          <div key={status}
            onDragOver={(e) => { e.preventDefault(); setOver(status); }}
            onDragLeave={() => setOver(null)}
            onDrop={(e) => {
              e.preventDefault(); setOver(null);
              const id = e.dataTransfer.getData("text/task");
              if (id) start(async () => { move({ id, status }); await updateTask(id, { status }); });
            }}
            className={clsx("min-h-60 rounded-lg border p-2 transition-colors", over === status ? "border-forest/40 bg-sage/60" : "border-line bg-line-2/50")}>
            <h2 className="flex items-center gap-2 px-1.5 pb-2 pt-1 text-[13px] font-semibold">{label}<span className="font-normal text-ink-3">{col.length}</span></h2>
            <div className="space-y-2">
              {col.map((t) => (
                <Link key={t.id} href={`/tasks/${t.number}`} draggable={!t.readOnly} onDragStart={(e) => e.dataTransfer.setData("text/task", t.id)}
                  className="block cursor-grab rounded-md border border-line bg-surface p-3 hover:border-line active:cursor-grabbing">
                  <p className={clsx("mb-2", t.status === "done" && "text-ink-3 line-through")}>{t.title}</p>
                  {t.kr && <p className="mb-2 flex items-center gap-1 truncate text-[13px] text-ink-2"><Target size={11} className="flex-none text-forest" />{t.kr}</p>}
                  <div className="flex items-center gap-2 text-[13px] text-ink-3">
                    <span>BR-{t.number}</span>
                    {t.priority !== "normal" && <PriorityIcon p={t.priority} />}
                    {t.dueLabel && <span className={clsx(t.overdue && t.status !== "done" && "font-medium text-urgent")}>{t.dueLabel}</span>}
                    <span className="ml-auto"><Avatar user={t.assignee} size={20} /></span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
