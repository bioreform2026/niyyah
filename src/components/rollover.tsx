"use client";
import { useTransition } from "react";
import { CalendarClock } from "lucide-react";
import { rollOverdue } from "@/lib/actions";

export function Rollover({ count }: { count: number }) {
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-md border border-urgent/20 bg-[#FFECEB] px-3 py-2">
      <CalendarClock size={16} className="text-urgent" />
      <p className="flex-1 text-ink-2"><b className="font-medium text-ink">{count} overdue</b> from earlier days. Move them to today, or open each to reschedule.</p>
      <button className="btn btn-line h-7 text-[13px]" disabled={pending} onClick={() => start(() => rollOverdue())}>{pending ? "Moving…" : "Move all to today"}</button>
    </div>
  );
}
