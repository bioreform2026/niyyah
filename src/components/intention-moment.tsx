"use client";

import { useEffect, useState } from "react";
import { AN_AM_162 } from "@/lib/faith";

/**
 * Each time a task is added, a few seconds with al-An'am 6:162: the work, like the prayer,
 * is for Allah. Tap to close; it leaves on its own. Only for people with salah features on.
 */
export function IntentionMoment() {
  const [show, setShow] = useState(0);
  useEffect(() => {
    const on = () => { if (document.documentElement.dataset.faith === "1") setShow((n) => n + 1); };
    window.addEventListener("niyyah:task-added", on);
    return () => window.removeEventListener("niyyah:task-added", on);
  }, []);
  useEffect(() => { if (!show) return; const t = setTimeout(() => setShow(0), 4200); return () => clearTimeout(t); }, [show]);
  if (!show) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[calc(72px+env(safe-area-inset-top))] z-[70] flex justify-center px-4">
      <button key={show} onClick={() => setShow(0)} aria-live="polite"
        className="intention pointer-events-auto w-full max-w-[460px] rounded-[18px] bg-ink px-6 py-5 text-center text-paper shadow-[var(--shadow-overlay)]">
        <p className="font-arabic text-[22px] leading-10" lang="ar" dir="rtl">{AN_AM_162.ar}</p>
        <p className="mt-1 text-[15px] leading-[22px] text-paper/85">{AN_AM_162.en}</p>
        <p className="mt-2 text-[12px] text-paper/55">{AN_AM_162.ref}</p>
        <span className="mt-3 block h-0.5 overflow-hidden rounded-full bg-paper/15"><span className="intention-bar block h-full bg-paper/60" /></span>
      </button>
    </div>
  );
}
