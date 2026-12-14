"use client";

import { useEffect, useState } from "react";
import { CircleHelp, X } from "lucide-react";
import { Illustration, type Scene } from "./illustrations";

export type GuideStep = { title: string; text: string };

// shared open/closed state per screen, remembered on this device
const listeners = new Map<string, Set<(v: boolean) => void>>();
const key = (id: string) => `niyyah.guide.${id}`;
function setOpen(id: string, v: boolean) {
  try { localStorage.setItem(key(id), v ? "open" : "closed"); } catch { /* private mode */ }
  listeners.get(id)?.forEach((f) => f(v));
}
function useOpen(id: string) {
  const [open, set] = useState(false);
  useEffect(() => {
    let v: string | null = null;
    try { v = localStorage.getItem(key(id)); } catch { /* ignore */ }
    // first visit on a wide screen: show how it works; phones get the tour instead
    set(v === null ? window.matchMedia("(min-width: 768px)").matches : v === "open");
    const s = listeners.get(id) ?? new Set(); s.add(set); listeners.set(id, s);
    return () => { s.delete(set); };
  }, [id]);
  return open;
}

export function GuideToggle({ id }: { id: string }) {
  const open = useOpen(id);
  return (
    <button className="btn btn-quiet" aria-expanded={open} onClick={() => setOpen(id, !open)}>
      <CircleHelp size={16} /><span className="hidden sm:inline">How this works</span><span className="sm:hidden">Help</span>
    </button>
  );
}

const TONE_BG: Record<string, string> = { green: "#F1FAF6", amber: "#FEF8EE", indigo: "#F5F5FD", teal: "#F0F8FB", rose: "#FDF4F7", slate: "#F6F8F7" };

export function GuidePanel({ id, scene, steps, tone }: { id: string; scene: Scene; steps: GuideStep[]; tone: string }) {
  const open = useOpen(id);
  if (!open) return null;
  return (
    <section className="rise relative mt-5 overflow-hidden rounded-xl border border-line" style={{ background: TONE_BG[tone] ?? TONE_BG.green }} aria-label="How this works">
      <button className="btn btn-quiet absolute right-2 top-2 h-8 w-8 px-0" onClick={() => setOpen(id, false)} aria-label="Hide"><X size={16} /></button>
      <div className="flex flex-col gap-5 p-5 md:flex-row md:items-center">
        <Illustration scene={scene} size={150} className="mx-auto hidden flex-none md:mx-0 md:block" />
        <ol className="grid flex-1 gap-4 sm:grid-cols-3">
          {steps.map((s, i) => (
            <li key={i} className="flex gap-3">
              <span className="grid h-7 w-7 flex-none place-items-center rounded-full bg-surface text-[13px] font-bold text-forest shadow-[var(--shadow-raised)]">{i + 1}</span>
              <div>
                <p className="font-semibold text-ink">{s.title}</p>
                <p className="mt-0.5 text-[14px] text-ink-2">{s.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
      <div className="flex justify-end border-t border-line/60 px-5 py-2.5">
        <button className="btn btn-line h-8" onClick={() => setOpen(id, false)}>Got it</button>
      </div>
    </section>
  );
}

