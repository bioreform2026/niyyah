"use client";
import { useTransition } from "react";
import { CalendarClock } from "lucide-react";
import { rollOverdue } from "@/lib/actions";

export function Rollover({ count }: { count: number }) {
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-[#F1D6A6] bg-dawn-soft px-3 py-2.5 sm:flex-row sm:items-center sm:gap-3">
      <CalendarClock size={17} className="text-warn-text" />
      <p className="flex-1 text-ink-2"><b className="font-medium text-ink">{count} overdue</b> from earlier days. Move them to today, or open each to reschedule.</p>
      <button className="btn btn-line h-7 text-[13px]" disabled={pending} onClick={() => start(() => rollOverdue())}>{pending ? "Moving…" : "Move all to today"}</button>
    </div>
  );
}
