"use client";

import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import clsx from "clsx";
import { MessagesSquare } from "lucide-react";
import { updateTask } from "@/lib/actions";
import { Avatar } from "./ui";

export type CalItem = { id: string; kind: "task" | "request"; date: string; title: string; href: string; done: boolean; urgent: boolean; who?: { name: string; color: string }; movable: boolean };

export function CalendarGrid({ days, month, today, items, islamic }: { days: string[]; month: string; today: string; items: CalItem[]; islamic?: Record<string, { h: string; day?: { label: string; kind: string } }> }) {
  const [list, move] = useOptimistic(items, (s, a: { id: string; date: string }) => s.map((i) => (i.id === a.id ? { ...i, date: a.date } : i)));
  const [, start] = useTransition();
  const [over, setOver] = useState<string | null>(null);
  return (
    <div className="overflow-x-auto">
      <div className="grid min-w-[760px] grid-cols-7 overflow-hidden rounded-[14px] border border-line">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="border-b border-line bg-surface-2 px-2.5 py-2 text-[13px] font-medium text-ink-3">{d}</div>)}
        {days.map((d, i) => {
          const mine = list.filter((x) => x.date === d);
          const inMonth = d.startsWith(month);
          return (
            <div key={d} aria-label={d}
              onDragOver={(e) => { e.preventDefault(); setOver(d); }} onDragLeave={() => setOver(null)}
              onDrop={(e) => { e.preventDefault(); setOver(null); const id = e.dataTransfer.getData("text/task"); if (id) start(async () => { move({ id, date: d }); await updateTask(id, { dueDate: d }); }); }}
              className={clsx("min-h-32 border-line p-2", i % 7 !== 6 && "border-r", i < 35 && "border-b", !inMonth && "bg-surface-2/60", over === d && "bg-surface-3")}>
              <div className="mb-1 flex items-center justify-between gap-1">
                <span className={clsx("flex h-7 w-7 items-center justify-center rounded-full text-[14px]", d === today ? "bg-ink font-semibold text-paper" : inMonth ? "font-medium text-ink" : "text-ink-3")}>{Number(d.slice(8))}</span>
                {islamic?.[d] && <span className="text-[12px] text-ink-3" title="Hijri date">{islamic[d].h}</span>}
              </div>
              {islamic?.[d]?.day && <p className={clsx("mb-1 truncate rounded-[6px] px-1.5 text-[12px] font-medium leading-5", islamic[d].day!.kind === "eid" ? "bg-success-soft text-success" : islamic[d].day!.kind === "fast" ? "bg-info-soft text-info" : "bg-surface-2 text-ink-2")}>{islamic[d].day!.label}</p>}
              <ul className="space-y-1">
                {mine.slice(0, 5).map((x) => (
                  <li key={x.id}>
                    <Link href={x.href} draggable={x.movable} onDragStart={(e) => e.dataTransfer.setData("text/task", x.id)}
                      className={clsx("flex items-center gap-1.5 rounded-sm px-1.5 py-0.5 text-[12px] leading-5",
                        x.kind === "request" ? "bg-discovery-soft text-discovery" : x.done ? "bg-line-2 text-ink-3 line-through" : x.urgent ? "bg-urgent-soft text-urgent" : "bg-sage text-sky",
                        x.movable && "cursor-grab active:cursor-grabbing")}>
                      {x.kind === "request" ? <MessagesSquare size={11} className="flex-none" /> : x.who ? <Avatar user={x.who} size={14} /> : null}
                      <span className="truncate">{x.title}</span>
                    </Link>
                  </li>
                ))}
                {mine.length > 5 && <li className="px-1.5 text-[12px] text-ink-3">{mine.length - 5} more</li>}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
}
