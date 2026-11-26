"use client";

import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import clsx from "clsx";
import { Check, Users, Clock, RotateCcw } from "lucide-react";
import { logSalah } from "@/lib/actions";
import type { Prayer, SalahStatus } from "@/db/schema";

type P = { id: Prayer; label: string; time: string; started: boolean };

const STATUS: Record<SalahStatus, { label: string; short: string; cls: string; icon: typeof Check }> = {
  jamaah: { label: "With jamaah", short: "Jamaah", cls: "bg-forest text-white border-forest", icon: Users },
  ontime: { label: "On time", short: "On time", cls: "bg-sage text-forest border-forest/30", icon: Check },
  late: { label: "Prayed late", short: "Late", cls: "bg-dawn-soft text-[#7A5518] border-dawn/40", icon: Clock },
  qadha: { label: "Made up (qadha)", short: "Qadha", cls: "bg-line-2 text-ink-2 border-line", icon: RotateCcw },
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
    <section className="rounded-lg border border-line bg-surface p-4" aria-labelledby="salah-h">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 id="salah-h" className="text-[15px] font-semibold">Salah</h2>
        <div className="flex rounded-md bg-line-2 p-0.5 text-xs" role="tablist" aria-label="Which day">
          {(["today", "yesterday"] as const).map((d) => (
            <button key={d} role="tab" aria-selected={day === d} onClick={() => { setDay(d); setMenu(null); }}
              className={clsx("rounded px-2 py-0.5 capitalize", day === d ? "bg-surface font-medium text-ink shadow-sm" : "text-ink-3")}>{d}</button>
          ))}
        </div>
      </div>
      <p className="-mt-1.5 mb-2.5 text-xs text-ink-3">{done} of 5 {day}{streak > 0 && <>, <b className="text-forest">{streak}</b> full day{streak === 1 ? "" : "s"} in a row</>}</p>
      <div className="grid grid-cols-5 gap-1.5">
        {prayers.map((p) => {
          const s = state[p.id];
          const meta = s ? STATUS[s] : null;
          return (
            <div key={p.id} className="relative">
              <button
                disabled={!p.started && !s}
                onClick={() => (s ? setMenu(menu === p.id ? null : p.id) : set(p.id, "ontime"))}
                onContextMenu={(e) => { e.preventDefault(); if (p.started || s) setMenu(p.id); }}
                aria-haspopup="menu" aria-expanded={menu === p.id}
                className={clsx("flex w-full flex-col items-center gap-1 rounded-md border px-1 py-2.5 transition-colors",
                  meta ? meta.cls : p.started ? "border-dashed border-ink-3/50 hover:border-forest hover:bg-sage/60" : "border-line-2 text-ink-3/60")}>
                <span className="grid h-6 w-6 place-items-center">
                  {meta ? <meta.icon size={16} /> : <span className={clsx("h-2.5 w-2.5 rounded-full border", p.started ? "border-ink-3" : "border-ink-3/40")} />}
                </span>
                <span className="text-[13px] font-medium leading-none">{p.label}</span>
                <span className={clsx("text-[11px] leading-none", meta && s === "jamaah" ? "text-white/80" : "text-ink-3")}>{meta ? meta.short : day === "today" ? p.time : "Not logged"}</span>
              </button>
              {menu === p.id && <StatusMenu onPick={(v) => set(p.id, v)} onClose={() => setMenu(null)} current={s ?? null} />}
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-ink-3">{day === "today" ? "Tap once to mark on time. Tap again to change it to jamaah, late or qadha." : "Missed logging one yesterday? Fill it in here."}</p>

      <div className="mt-4 flex items-end justify-between border-t border-line-2 pt-3" aria-label="Last 7 days">
        {week.map((d) => (
          <div key={d.date} className="flex flex-col items-center gap-1">
            <div className="flex h-7 flex-col-reverse gap-[2px]">
              {Array.from({ length: 5 }).map((_, i) => (
                <span key={i} className={clsx("h-[4px] w-5 rounded-sm", i < d.count ? (d.count === 5 ? "bg-forest" : "bg-forest/55") : "bg-line-2")} />
              ))}
            </div>
            <span className={clsx("text-[11px]", d.isToday ? "font-semibold text-ink" : "text-ink-3")}>{d.label}</span>
          </div>
        ))}
      </div>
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
    <div ref={ref} role="menu" className="sheet absolute left-1/2 top-full z-30 mt-1 w-44 -translate-x-1/2 rounded-md border border-line bg-surface p-1 shadow-xl">
      {(Object.keys(STATUS) as SalahStatus[]).map((k) => {
        const S = STATUS[k];
        return (
          <button key={k} role="menuitemradio" aria-checked={current === k} onClick={() => onPick(k)}
            className={clsx("flex w-full items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-line-2", current === k && "font-medium text-forest")}>
            <S.icon size={14} /> {S.label}
          </button>
        );
      })}
      {current && <button role="menuitem" onClick={() => onPick(null)} className="mt-1 w-full rounded border-t border-line-2 px-2 py-1.5 text-left text-ink-3 hover:bg-line-2">Clear</button>}
    </div>
  );
}
