"use client";

import { useEffect, useState } from "react";
import clsx from "clsx";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Illustration, type Scene } from "./illustrations";
import { AskMark, compose } from "./ui";

type Slide = { scene: Scene; title: string; text: string; demo?: React.ReactNode };

/** A short first-run walkthrough. Opens once per device; "Take the tour" in the sidebar reopens it. */
export function WelcomeTour({ faith, name }: { faith: boolean; name: string }) {
  const [open, setOpen] = useState(false);
  const [i, setI] = useState(0);

  useEffect(() => {
    try { if (!localStorage.getItem("niyyah.toured")) setOpen(true); } catch { /* private mode */ }
    const on = () => { setI(0); setOpen(true); };
    window.addEventListener("niyyah:tour", on);
    return () => window.removeEventListener("niyyah:tour", on);
  }, []);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === "ArrowRight") setI((x) => Math.min(x + 1, slides.length - 1)); if (e.key === "ArrowLeft") setI((x) => Math.max(x - 1, 0)); if (e.key === "Escape") close(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  const close = () => { setOpen(false); try { localStorage.setItem("niyyah.toured", "1"); } catch { /* ignore */ } };
  const first = name.split(" ")[0];

  const slides: Slide[] = [
    { scene: "welcome", title: `${faith ? "Assalamu alaikum" : "Welcome"}, ${first}`, text: "Niyyah keeps the team's day, work and goals in one calm place. Six things to know, about a minute." },
    { scene: "day", title: faith ? "Your day, shaped around salah" : "Your day, in five parts", text: faith ? "Today shows what's due in the part of the day it belongs: after Fajr, after Dhuhr, and so on. The arc shows where you are right now." : "Today shows what's due in the part of the day it belongs: morning, midday, afternoon, evening, night." },
    {
      scene: "tasks", title: "Add anything in one line", text: "Tap + or press C, then write it the way you'd say it. Niyyah picks out the date, time, person and priority.",
      demo: (
        <div className="mx-auto mt-4 max-w-sm rounded-lg border border-line bg-surface p-3 text-left shadow-[var(--shadow-raised)]">
          <p className="font-medium text-ink">Send Zepto samples fri 5pm @azhar !high</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {["Fri", "5 pm", "Azhar", "High"].map((c) => <span key={c} className="chip chip-on h-7 text-[12px]">{c}</span>)}
          </div>
        </div>
      ),
    },
    { scene: "day", title: faith ? "Begin with your niyyah" : "Start with why", text: faith ? "Give any task or goal one line of intention. Focus mode then shows one task at a time, opens with Bismillah, and fills a tasbih as you finish. Start a timer on a task to track the time it takes." : "Give any task or goal one line on why it matters. Focus mode shows one task at a time. Start a timer on a task to track the time it takes." },
    { scene: "goals", title: "Goals that fill up as you work", text: "Link a task to a key result. As it and its sub-tasks get done, progress on Today and on Goals fills on their own. Log time on any task and it adds up on the goal too." },
    {
      scene: "requests", title: "Ask, don't chase", text: "Use “Ask for update” instead of WhatsApp follow-ups. And Ask Niyyah answers questions about your work, or turns “do this, this and this” into tasks.",
      demo: <p className="mx-auto mt-4 inline-flex items-center gap-2 rounded-md bg-ink px-3.5 py-2 font-medium text-on-forest"><AskMark size={18} /> Press A anywhere to ask</p>,
    },
  ];
  const s = slides[i];
  const last = i === slides.length - 1;

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-scrim md:items-center md:p-6" role="dialog" aria-modal="true" aria-label="Welcome to Niyyah">
      <div className="sheet-up w-full max-w-[560px] overflow-hidden rounded-t-2xl bg-surface shadow-[var(--shadow-overlay)] md:rounded-2xl">
        <div className="relative bg-paper px-6 pb-2 pt-8 text-center">
          <button className="absolute right-3 top-3 rounded-md px-2 py-1 text-[13px] font-medium text-ink-3 hover:bg-surface hover:text-ink" onClick={close}>Skip</button>
          <div key={i} className="rise"><Illustration scene={s.scene} size={210} className="mx-auto" /></div>
        </div>
        <div key={`t${i}`} className="rise px-6 pb-2 pt-3 text-center md:px-10">
          <h2 className="text-[22px] leading-7">{s.title}</h2>
          <p className="mx-auto mt-2 max-w-[44ch] text-[15px] text-ink-2">{s.text}</p>
          {s.demo}
        </div>
        <div className="flex items-center justify-between gap-3 px-6 pb-[max(20px,env(safe-area-inset-bottom))] pt-5">
          <button className={clsx("btn btn-quiet", i === 0 && "invisible")} onClick={() => setI(i - 1)}><ArrowLeft size={16} /> Back</button>
          <div className="flex gap-1.5" aria-label={`Step ${i + 1} of ${slides.length}`}>
            {slides.map((_, j) => <button key={j} onClick={() => setI(j)} aria-label={`Go to step ${j + 1}`} className={clsx("h-2 rounded-full transition-all", j === i ? "w-6 bg-forest" : "w-2 bg-line")} />)}
          </div>
          {last
            ? <button className="btn btn-primary" onClick={() => { close(); setTimeout(() => compose({ kind: "task" }), 150); }}>Add my first task</button>
            : <button className="btn btn-primary" onClick={() => setI(i + 1)} autoFocus>Next <ArrowRight size={16} /></button>}
        </div>
      </div>
    </div>
  );
}
