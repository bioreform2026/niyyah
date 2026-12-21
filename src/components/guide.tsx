"use client";

import { useEffect, useRef, useState } from "react";
import { CircleHelp } from "lucide-react";

export type GuideStep = { title: string; text: string };

/**
 * "How this works": the three things to know about this screen. It opens by itself the first
 * time someone visits the screen, then stays a tap away.
 */
export function GuideToggle({ id, steps }: { id: string; steps?: GuideStep[] }) {
  const [open, setOpen] = useState(false);
  const [side, setSide] = useState<"left" | "right">("right");
  const box = useRef<HTMLDivElement>(null);
  // open toward whichever side has room
  useEffect(() => { if (open && box.current) setSide(box.current.getBoundingClientRect().left < window.innerWidth / 2 ? "left" : "right"); }, [open]);
  useEffect(() => {
    try {
      if (localStorage.getItem("niyyah.toured") && !localStorage.getItem(`niyyah.intro.${id}`)) { setOpen(true); localStorage.setItem(`niyyah.intro.${id}`, "1"); }
    } catch { /* private mode */ }
  }, [id]);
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
          className={`toast-in absolute ${side === "left" ? "left-0" : "right-0"} top-12 z-30 w-[min(380px,calc(100vw-32px))] rounded-[16px] bg-surface p-5 shadow-[var(--shadow-overlay)]`}>
          <p className="mb-3 text-[17px] font-semibold tracking-[-0.015em]">How this works</p>
          <ol className="space-y-3">
            {steps.map((s, i) => (
              <li key={i} className="grid grid-cols-[20px_1fr] gap-x-2.5">
                <span className="grid h-5 w-5 place-items-center rounded-full bg-ink text-[12px] font-semibold tabular-nums text-paper">{i + 1}</span>
                <p className="text-[15px] leading-[22px] text-ink-2"><b className="font-semibold text-ink">{s.title}.</b> {s.text}</p>
              </li>
            ))}
          </ol>
          <div className="mt-4 flex items-center justify-between">
            <button className="text-[14px] font-medium text-ink-2 underline-offset-2 hover:underline" onClick={() => { setOpen(false); window.dispatchEvent(new Event("niyyah:tour")); }}>Take the full tour</button>
            <button className="btn btn-primary h-9" onClick={() => setOpen(false)}>Got it</button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Plain-language meanings for the words the app uses. */
export const TERMS = {
  objective: ["Objective", "What we want to achieve this quarter, in one sentence anyone understands. Example: “Close the ₹1.5 crore round.”"],
  kr: ["Key result", "How we'll know the objective worked: a number we move (40 accounts), a milestone (licence received), or a set of tasks that must get done. 2 to 4 per objective."],
  checkin: ["Check-in", "Once a week, the owner updates where the number is now and how sure they are we'll hit it. Takes 30 seconds."],
  confidence: ["How sure", "From 1 (won't happen) to 10 (certain). Below 5 flags the key result as at risk, so the team can help early."],
  weight: ["How much it counts", "Normal for most. Double means this key result moves the objective twice as much as the others."],
  pace: ["Pace", "The tick on each bar is where we should be today if progress were steady through the quarter."],
  personal: ["My OKRs", "The results you're individually responsible for this quarter. You and admins see them, and they're counted separately from the team's shared OKRs."],
  routine: ["Routine", "A task that comes back on a schedule, like every Monday or every day after Fajr."],
  block: ["Part of the day", "When in the day you'll do it: after Fajr, Dhuhr, Asr, Maghrib or Isha. Today groups your tasks this way."],
  niyyah: ["Niyyah", "Your intention: the why behind the work. Write it once; Niyyah shows it again when you focus and when you finish."],
} as const;

/** A word with a tap-to-read meaning. */
export function Explain({ term, children }: { term: keyof typeof TERMS; children?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", off);
    return () => document.removeEventListener("mousedown", off);
  }, [open]);
  const [title, text] = TERMS[term];
  return (
    <span className="relative inline-block" ref={box}>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="inline-flex items-center gap-1 underline decoration-ink-3/50 decoration-dotted underline-offset-4 hover:decoration-ink">
        {children ?? title}<CircleHelp size={13} className="text-ink-3" aria-hidden />
      </button>
      {open && (
        <span role="tooltip" className="toast-in absolute left-0 top-full z-40 mt-2 block w-[min(300px,calc(100vw-48px))] rounded-[12px] bg-ink p-3.5 text-left text-[14px] font-normal leading-5 text-paper shadow-[var(--shadow-overlay)]">
          <b className="mb-0.5 block font-semibold">{title}</b>{text}
        </span>
      )}
    </span>
  );
}
