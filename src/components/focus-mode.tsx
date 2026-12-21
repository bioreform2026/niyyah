"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { snoozeTask, toggleTask } from "@/lib/actions";
import { buzz } from "@/lib/native";

type Q = { id: string; number: number; title: string; note: string | null; late: boolean; block: string | null; niyyah?: string | null };

/** 33 beads, like a tasbih: the day's progress, filled bead by bead. */
function Tasbih({ done, total }: { done: number; total: number }) {
  const filled = total ? Math.round((done / total) * 33) : 0;
  return (
    <svg viewBox="0 0 140 140" width="132" height="132" role="img" aria-label={`${done} of ${total} done today`}>
      {Array.from({ length: 33 }, (_, i) => {
        const a = (i / 33) * Math.PI * 2 - Math.PI / 2;
        return <circle key={i} cx={70 + 56 * Math.cos(a)} cy={70 + 56 * Math.sin(a)} r={i === 0 ? 5.5 : 4.2}
          style={{ fill: i < filled ? "var(--color-sky-deep)" : "var(--color-line)", transition: "fill .4s" }} />;
      })}
      <text x="70" y="68" textAnchor="middle" style={{ fill: "var(--color-ink)", font: "600 22px var(--font-sans)" }}>{done}</text>
      <text x="70" y="88" textAnchor="middle" style={{ fill: "var(--color-ink-3)", font: "400 12px var(--font-sans)" }}>of {total} today</text>
    </svg>
  );
}

export function FocusMode({ period, until, faith, queue: initial, doneToday, totalToday }: {
  period: string; until: { label: string; at: string; time: string } | null; faith: boolean; queue: Q[]; doneToday: number; totalToday: number;
}) {
  const [queue, setQueue] = useState(initial);
  const [done, setDone] = useState(doneToday);
  const [, start] = useTransition();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => { setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t); }, []);
  const mins = until && now ? Math.max(0, Math.round((new Date(until.at).getTime() - now) / 60000)) : null;
  const t = queue[0];
  const after = useMemo(() => queue.slice(1, 4), [queue]);

  const complete = () => {
    if (!t) return;
    buzz(); setDone((d) => d + 1); setQueue((q) => q.slice(1));
    start(async () => { await toggleTask(t.id); });
  };
  const later = () => setQueue((q) => (q.length > 1 ? [...q.slice(1), q[0]] : q));
  const tomorrow = () => { if (!t) return; setQueue((q) => q.slice(1)); start(async () => { await snoozeTask(t.id, "tomorrow"); }); };

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === "INPUT") return;
      if (e.key === "Enter" || e.key === "d") { e.preventDefault(); complete(); }
      if (e.key === "l" || e.key === "ArrowRight") later();
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-48px)] max-w-[720px] flex-col px-6 py-6 md:py-10">
      <div className="flex items-center justify-between text-[14px] text-ink-3">
        <span>{period}{until && mins !== null && <> · {until.label} in {mins < 60 ? `${mins} min` : `${Math.floor(mins / 60)}h ${mins % 60}m`}</>}</span>
        <Link href="/" className="btn btn-quiet h-10 w-10 px-0" aria-label="Leave focus"><X size={20} /></Link>
      </div>

      {mins !== null && mins <= 10 && faith && (
        <p className="mt-4 rounded-lg bg-dawn-soft px-4 py-3 text-warn-text">{until!.label} is close. A good moment to wrap up and get ready for salah.</p>
      )}

      <div className="flex flex-1 flex-col justify-center py-10">
        {t ? (
          <div key={t.id} className="rise">
            {faith && <p className="mb-4 font-arabic text-[22px] text-ink-3" lang="ar">بِسْمِ اللَّهِ</p>}
            {t.late && <p className="mb-3 text-[14px] text-ink-3">From an earlier day</p>}
            <h1 className="font-quiet text-[34px] font-normal leading-[1.18] tracking-[-0.01em] md:text-[46px]">{t.title}</h1>
            {t.niyyah && <p className="mt-5 max-w-[60ch] border-l-2 border-sky-deep pl-3 text-[17px] leading-7 text-ink-2"><span className="block text-[13px] text-ink-3">{faith ? "Your niyyah" : "Why it matters"}</span>{t.niyyah}</p>}
            {t.note && <p className="mt-4 max-w-[60ch] text-[16px] leading-7 text-ink-2">{t.note}</p>}
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button onClick={complete} className="btn btn-primary h-12 rounded-full px-7 text-[16px]">Done</button>
              <button onClick={later} className="btn btn-line h-12 rounded-full px-6 text-[16px]" disabled={queue.length < 2}>Later</button>
              <button onClick={tomorrow} className="btn btn-quiet h-12 rounded-full px-4">Tomorrow</button>
              <Link href={`/tasks/${t.number}`} className="btn btn-quiet h-12 rounded-full px-4">Open</Link>
            </div>
          </div>
        ) : (
          <div className="rise text-center">
            <h1 className="font-quiet text-[38px] font-normal leading-tight">{faith ? "Alhamdulillah." : "All clear."}</h1>
            <p className="mt-3 text-ink-2">Nothing left for {period.toLowerCase()}. {until ? `Rest before ${until.label}, or ` : ""}<Link href="/" className="text-forest underline underline-offset-2">pull something from later</Link>.</p>
          </div>
        )}
      </div>

      <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-end sm:justify-between">
        <Tasbih done={done} total={Math.max(totalToday, done)} />
        {after.length > 0 && (
          <div className="w-full max-w-[320px] text-[14px]">
            <p className="mb-1.5 text-ink-3">After this</p>
            <ol className="space-y-1.5 text-ink-2">{after.map((x) => <li key={x.id} className="truncate">{x.title}</li>)}</ol>
          </div>
        )}
      </div>
    </div>
  );
}
