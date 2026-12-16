"use client";

import { useEffect, useRef, useState } from "react";
import { CircleHelp } from "lucide-react";

export type GuideStep = { title: string; text: string };

/** "How this works": a small popover with the three things to know about this screen. Closed until asked. */
export function GuideToggle({ id, steps }: { id: string; steps?: GuideStep[] }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", off); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", off); document.removeEventListener("keydown", esc); };
  }, [open]);
  if (!steps?.length) return null;
  return (
    <div className="relative" ref={box}>
      <button className="btn btn-quiet px-2.5 text-ink-3 hover:text-ink" aria-expanded={open} aria-controls={`guide-${id}`} onClick={() => setOpen(!open)}>
        <CircleHelp size={17} /><span className="hidden sm:inline">How this works</span>
      </button>
      {open && (
        <div id={`guide-${id}`} role="dialog" aria-label="How this works"
          className="toast-in absolute right-0 top-10 z-30 w-[min(360px,calc(100vw-32px))] rounded-lg border border-line bg-surface p-4 shadow-[var(--shadow-overlay)]">
          <ol className="space-y-3">
            {steps.map((s, i) => (
              <li key={i} className="grid grid-cols-[20px_1fr] gap-x-2.5">
                <span className="pt-px text-[13px] font-bold tabular-nums text-forest">{i + 1}</span>
                <p className="text-[14px] leading-5 text-ink-2"><b className="font-semibold text-ink">{s.title}.</b> {s.text}</p>
              </li>
            ))}
          </ol>
          <button className="mt-3 text-[13px] font-medium text-forest hover:underline" onClick={() => { setOpen(false); window.dispatchEvent(new Event("niyyah:tour")); }}>Take the full tour</button>
        </div>
      )}
    </div>
  );
}
