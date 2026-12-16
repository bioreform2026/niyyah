"use client";

import { useEffect, useState } from "react";

type B = { id: string; label: string; arabic?: string; start: string; end: string; time: string; open?: number; done?: number };
export type Mark = { id: string; title: string; at: string; done: boolean; block: string };

/**
 * The sky of the day: Fajr to Isha (or morning to night), the sun at "now",
 * and every task for today sitting where it belongs. Done ones fill in.
 */
export function DayArc({ blocks, faith, sunrise, marks = [] }: { blocks: B[]; faith: boolean; sunrise?: string; marks?: Mark[] }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => { setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(t); }, []);

  const t0 = new Date(blocks[0].start).getTime() - 40 * 60_000;
  const t1 = new Date(blocks[4].start).getTime() + 150 * 60_000;
  const pos = (ms: number) => Math.max(0, Math.min(1, (ms - t0) / (t1 - t0)));
  const pct = (iso: string) => pos(new Date(iso).getTime()) * 100;

  const sr = sunrise ? pct(sunrise) : pct(blocks[0].start) + 6;
  const dh = pct(blocks[1].start), as = pct(blocks[2].start), mg = pct(blocks[3].start), is = pct(blocks[4].start);
  const sky = `linear-gradient(90deg,
    #24345F 0%, #3B4A7A ${Math.max(0, sr - 9)}%, #E3B967 ${sr}%, #F3E2BE ${sr + 5}%,
    #E3EFEA ${(sr + dh) / 2}%, #D6EAE2 ${dh}%, #DCEBE6 ${as - 4}%, #F1DDB0 ${as + (mg - as) * 0.55}%,
    #E7A978 ${mg - 1.5}%, #8E5D74 ${mg + 3}%, #3A3E6A ${(mg + is) / 2}%, #1E2747 ${is}%, #161D36 100%)`;

  const p = now ? pos(now) : null;
  // sun rides a gentle arc between sunrise and maghrib
  const srP = sr / 100, mgP = mg / 100;
  const dayFrac = p === null ? 0 : (p - srP) / (mgP - srP);
  const isDay = dayFrac > 0 && dayFrac < 1;
  const sunY = isDay ? 78 - Math.sin(dayFrac * Math.PI) * 52 : 76;

  return (
    <div className="relative">
      <div className="relative h-[150px] overflow-hidden rounded-xl md:h-[168px]" style={{ background: sky }} role="img"
        aria-label={`Day timeline from ${blocks[0].label} to ${blocks[4].label}`}>
        {/* past is veiled so the remaining day reads clearly */}
        {p !== null && <div className="absolute inset-y-0 left-0 bg-[#F6F7F5]/20 backdrop-saturate-50" style={{ width: `${p * 100}%` }} />}
        <svg className="absolute inset-0 h-full w-full" preserveAspectRatio="none" viewBox="0 0 100 100" aria-hidden>
          <path d={`M ${sr} 80 Q ${(sr + mg) / 2} -26 ${mg} 80`} fill="none" stroke="#fff" strokeOpacity=".45" strokeWidth=".35" strokeDasharray="1 1.2" vectorEffect="non-scaling-stroke" />
          <line x1="0" x2="100" y1="80" y2="80" stroke="#fff" strokeOpacity=".35" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        </svg>
        {blocks.map((b) => (
          <div key={b.id} className="absolute bottom-0 top-[61%] w-px bg-white/55" style={{ left: `${pct(b.start)}%` }} />
        ))}
        {marks.map((m, i) => {
          // tasks in the same part of the day stack upward a little so they don't hide each other
          const same = marks.filter((x, j) => j < i && Math.abs(pct(x.at) - pct(m.at)) < 1.6).length;
          return (
            <a key={m.id} href={`#block-${m.block}`} title={`${m.done ? "Done: " : ""}${m.title}`}
              className="absolute -translate-x-1/2 translate-y-1/2" style={{ left: `${Math.min(97, Math.max(3, pct(m.at)))}%`, bottom: `${20 + same * 11}%` }}>
              <span className={m.done ? "block h-2.5 w-2.5 rounded-full bg-white shadow-[0_0_0_2px_rgba(255,255,255,.35)]" : "block h-2.5 w-2.5 rounded-full border-2 border-white/90 bg-white/10"} />
            </a>
          );
        })}
        {p !== null && (
          <>
            <div className="absolute inset-y-0 w-px bg-white/80" style={{ left: `${p * 100}%` }} />
            <div className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${p * 100}%`, top: `${sunY}%` }}>
              {isDay
                ? <span className="block h-5 w-5 rounded-full bg-[#FFE7A8] shadow-[0_0_0_6px_rgba(255,231,168,.28),0_0_28px_8px_rgba(255,214,120,.55)]" />
                : <span className="block h-4 w-4 rounded-full bg-[#E9EEF7] shadow-[inset_-4px_-2px_0_0_#B9C3D9,0_0_18px_4px_rgba(233,238,247,.35)]" />}
            </div>
          </>
        )}
      </div>
      <div className="relative mt-2 h-[78px] sm:h-11">
        {blocks.map((b, i) => {
          const left = pct(b.start);
          // Fajr and Isha start at their tick; the rest centre on it
          const edge = i === 0 || i === 4 ? "translate-x-1.5" : "-translate-x-1/2 text-center";
          return (
            <a key={b.id} href={`#block-${b.id}`} className={`absolute leading-tight hover:text-forest ${edge} ${i === 2 || i === 4 ? "top-[36px] sm:top-0" : "top-0"}`} style={{ left: `${left}%` }}>
              <p className="whitespace-nowrap text-[13px] font-semibold">{b.label}</p>
              <p className="whitespace-nowrap text-xs text-ink-3">{b.time}{b.open ? <span className="ml-1 hidden font-medium text-ink-2 sm:inline">· {b.open} left</span> : null}</p>
            </a>
          );
        })}
      </div>
    </div>
  );
}
