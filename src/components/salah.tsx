"use client";

import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import clsx from "clsx";
import { Check, Users, Clock, RotateCcw } from "lucide-react";
import { logSalah } from "@/lib/actions";
import type { Prayer, SalahStatus } from "@/db/schema";

type P = { id: Prayer; label: string; time: string; started: boolean };

const STATUS: Record<SalahStatus, { label: string; short: string; cls: string; icon: typeof Check }> = {
  jamaah: { label: "With jamaah", short: "Jamaah", cls: "bg-ink text-paper border-ink", icon: Users },
  ontime: { label: "On time", short: "On time", cls: "bg-ink text-paper border-ink", icon: Check },
  late: { label: "Prayed late", short: "Late", cls: "bg-dawn-soft text-warn-text border-dawn", icon: Clock },
  qadha: { label: "Made up (qadha)", short: "Qadha", cls: "bg-surface-3 text-ink-2 border-surface-3", icon: RotateCcw },
};

export function SalahTracker({ prayers: todayPrayers, logs: todayLogs, yesterdayLogs, date, yesterday, streak, week }: {
  prayers: P[]; logs: Partial<Record<Prayer, SalahStatus>>; yesterdayLogs: Partial<Record<Prayer, SalahStatus>>; date: string; yesterday: string; streak: number;
  week: { date: string; label: string; count: number; isToday: boolean }[];
}) {
  const [day, setDay] = useState<"today" | "yesterday">("today");
  const [all, setOpt] = useOptimistic({ today: todayLogs, yesterday: yesterdayLogs },
    (s, a: { d: "today" | "yesterday"; p: Prayer; v: SalahStatus | null }) => ({ ...s, [a.d]: { ...s[a.d], [a.p]: a.v ?? undefined } }));
  const [, start] = useTransition();
  const [menu, setMenu] = useState<Prayer | null>(null);
  const state = all[day];
  // yesterday every prayer has passed, so all can be logged
  const prayers = day === "today" ? todayPrayers : todayPrayers.map((p) => ({ ...p, started: true }));
  const done = prayers.filter((p) => state[p.id]).length;

  const set = (p: Prayer, v: SalahStatus | null) => {
    setMenu(null);
    const d = day;
    start(async () => { setOpt({ d, p, v }); await logSalah(p, v, d === "today" ? date : yesterday); });
  };

  return (
    <section aria-labelledby="salah-h">
      <div className="flex items-center justify-between gap-2 border-b border-line pb-2">
        <h2 id="salah-h" className="text-[17px] font-semibold tracking-[-0.015em]">Salah <span className="ml-1 font-normal text-ink-3">{done}/5</span></h2>
        <div className="seg" role="tablist" aria-label="Which day">
          {(["today", "yesterday"] as const).map((d) => (
            <button key={d} role="tab" aria-selected={day === d} onClick={() => { setDay(d); setMenu(null); }} className="!min-h-8 capitalize">{d}</button>
          ))}
        </div>
      </div>
      <div className="mt-4 grid grid-cols-5">
        {prayers.map((p) => {
          const s = state[p.id];
          const meta = s ? STATUS[s] : null;
          return (
            <div key={p.id} className="relative flex flex-col items-center">
              <button
                disabled={!p.started && !s}
                onClick={() => (s ? setMenu(menu === p.id ? null : p.id) : set(p.id, "ontime"))}
                onContextMenu={(e) => { e.preventDefault(); if (p.started || s) setMenu(p.id); }}
                aria-haspopup="menu" aria-expanded={menu === p.id} aria-label={`${p.label}: ${meta ? meta.label : p.started ? "not logged, tap to mark on time" : "not yet"}`}
                className={clsx("grid h-12 w-12 place-items-center rounded-full border-[1.5px] transition-colors",
                  meta ? meta.cls : p.started ? "border-ink-3/60 text-ink-3 hover:border-ink hover:bg-surface-2" : "border-line text-line")}>
                {meta ? <meta.icon size={18} strokeWidth={2.2} /> : <span className={clsx("h-1.5 w-1.5 rounded-full", p.started ? "bg-ink-3" : "bg-line")} />}
              </button>
              <span className="mt-2 text-[13px] font-medium leading-none">{p.label}</span>
              <span className="mt-1 text-[12px] leading-none text-ink-3">{meta ? meta.short : day === "today" ? p.time : "Not logged"}</span>
              {menu === p.id && <StatusMenu onPick={(v) => set(p.id, v)} onClose={() => setMenu(null)} current={s ?? null} />}
            </div>
          );
        })}
      </div>
      <p className="mt-4 text-[13px] text-ink-3">
        {week.reduce((a, d) => a + d.count, 0)} of {week.length * 5} this week{streak > 0 && <> · <span className="font-medium text-ink">{streak} full day{streak === 1 ? "" : "s"}</span> in a row</>}
        <span className="block">{day === "today" ? "Tap to mark on time. Tap again for jamaah, late or qadha." : "Missed logging one yesterday? Fill it in here."}</span>
      </p>
    </section>
  );
}

function StatusMenu({ onPick, onClose, current }: { onPick: (v: SalahStatus | null) => void; onClose: () => void; current: SalahStatus | null }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const off = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && onClose();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    setTimeout(() => document.addEventListener("mousedown", off));
    document.addEventListener("keydown", esc);
    ref.current?.querySelector("button")?.focus();
    return () => { document.removeEventListener("mousedown", off); document.removeEventListener("keydown", esc); };
  }, [onClose]);
  return (
    <div ref={ref} role="menu" className="sheet absolute left-1/2 top-12 z-30 mt-1 w-48 -translate-x-1/2 rounded-[12px] bg-surface p-1.5 shadow-[var(--shadow-overlay)]">
      {(Object.keys(STATUS) as SalahStatus[]).map((k) => {
        const S = STATUS[k];
        return (
          <button key={k} role="menuitemradio" aria-checked={current === k} onClick={() => onPick(k)}
            className={clsx("flex min-h-10 w-full items-center gap-2.5 rounded-[8px] px-2.5 text-left hover:bg-surface-2", current === k && "font-semibold")}>
            <S.icon size={14} /> {S.label}
          </button>
        );
      })}
      {current && <button role="menuitem" onClick={() => onPick(null)} className="mt-1 flex min-h-10 w-full items-center rounded-[8px] px-2.5 text-left text-ink-3 hover:bg-surface-2">Clear</button>}
    </div>
  );
}
