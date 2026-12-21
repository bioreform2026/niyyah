"use client";
import { useState, useTransition } from "react";
import { ChevronRight, History } from "lucide-react";
import { rollOverdue } from "@/lib/actions";
import { toast } from "./ui";

/** Work from earlier days, kept calm: a short line you can open, with two ways to deal with it at once. */
export function Rollover({ count, children }: { count: number; children: React.ReactNode }) {
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);
  const run = (mode: "today" | "spread") => start(async () => { await rollOverdue(mode); toast({ text: mode === "today" ? `${count} moved to today` : `${count} spread over the next few days` }); });
  return (
    <section className="rounded-lg border border-line bg-surface" aria-label="From earlier days">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5">
        <button className="flex min-h-10 flex-1 items-center gap-2 text-left" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          <History size={17} className="text-ink-3" />
          <span><b className="font-semibold">{count} from earlier days</b> <span className="text-ink-3">still open</span></span>
          <ChevronRight size={16} className={`text-ink-3 transition-transform ${open ? "rotate-90" : ""}`} />
        </button>
        <div className="flex gap-2">
          <button className="btn btn-line h-9 text-[14px]" disabled={pending} onClick={() => run("spread")}>Spread over the week</button>
          <button className="btn btn-line h-9 text-[14px]" disabled={pending} onClick={() => run("today")}>All to today</button>
        </div>
      </div>
      {open && <div className="border-t border-line-2 p-1">{children}</div>}
    </section>
  );
}
