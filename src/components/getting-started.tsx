"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import clsx from "clsx";
import { Check, ChevronDown, X } from "lucide-react";
import { compose, ProgressRing } from "./ui";
import { askNiyyah } from "./assistant";

export type Step = { id: string; title: string; why: string; done: boolean; action: { label: string; kind: "task" | "assign" | "ask" | "update" | "link"; href?: string } };

/** The first week's checklist. Each step ticks itself when you actually do it. */
export function GettingStarted({ steps }: { steps: Step[] }) {
  const [hidden, setHidden] = useState(true);
  const [open, setOpen] = useState(false);
  useEffect(() => { try { setHidden(localStorage.getItem("niyyah.started") === "hide"); } catch { setHidden(false); } }, []);
  const done = steps.filter((s) => s.done).length;
  if (hidden || done === steps.length) return null;
  const next = steps.find((s) => !s.done);
  const run = (a: Step["action"]) => {
    if (a.kind === "task") compose({ kind: "task" });
    if (a.kind === "assign") compose({ kind: "task" });
    if (a.kind === "update") compose({ kind: "request", defaults: { reqType: "update" } });
    if (a.kind === "ask") askNiyyah("What's on my plate today?");
  };
  return (
    <section className="overflow-hidden rounded-lg border border-line bg-surface" aria-labelledby="gs-h">
      <div className="flex items-center gap-3 px-3 py-3">
        <ProgressRing value={done / steps.length} size={38} stroke={4} showPct={false} label={`${done} of ${steps.length} steps done`} />
        <div className="min-w-0 flex-1">
          <h2 id="gs-h" className="text-[15px]">Get set up <span className="font-normal text-ink-3">{done} of {steps.length}</span></h2>
          {next && <p className="truncate text-[13px] text-ink-2">Next: {next.title.toLowerCase()}</p>}
        </div>
        <button className="btn btn-quiet h-8 w-8 px-0" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={open ? "Collapse" : "Expand"}><ChevronDown size={16} className={clsx("transition-transform", !open && "-rotate-90")} /></button>
        <button className="btn btn-quiet h-8 w-8 px-0" onClick={() => { setHidden(true); try { localStorage.setItem("niyyah.started", "hide"); } catch { /* ignore */ } }} aria-label="Hide the setup list"><X size={16} /></button>
      </div>
      {open && (
        <ol className="divide-y divide-line-2 border-t border-line-2">
          {steps.map((s) => (
            <li key={s.id} className={clsx("flex items-center gap-3 px-3 py-2.5", s.done && "opacity-60")}>
              <span className={clsx("grid h-6 w-6 flex-none place-items-center rounded-full", s.done ? "bg-forest text-white" : "border-2 border-dashed border-input")}>{s.done && <Check size={13} strokeWidth={3} />}</span>
              <div className="min-w-0 flex-1">
                <p className={clsx("font-medium", s.done ? "text-ink-3 line-through decoration-ink-3/40" : "text-ink")}>{s.title}</p>
                {!s.done && <p className="text-[13px] text-ink-3">{s.why}</p>}
              </div>
              {!s.done && (s.action.kind === "link"
                ? <Link href={s.action.href!} className="btn btn-line h-8 flex-none">{s.action.label}</Link>
                : <button className="btn btn-line h-8 flex-none" onClick={() => run(s.action)}>{s.action.label}</button>)}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
