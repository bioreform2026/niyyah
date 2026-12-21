import clsx from "clsx";

type Seg = { id: string; label: string; time: string; start: string; end: string; open: number };

/**
 * The day as one fine line, Fajr to Fajr. What's gone is ink, what's left is grey, and the
 * part you're in fills with the hour's colour up to a dot that marks now.
 */
export function DayStrip({ segs, now }: { segs: Seg[]; now: string }) {
  const t0 = new Date(segs[0].start).getTime(), t1 = new Date(segs[segs.length - 1].end).getTime();
  const n = new Date(now).getTime();
  const pos = Math.max(0, Math.min(1, (n - t0) / (t1 - t0)));
  return (
    <div className="mt-8" role="img" aria-label={`Today: ${segs.map((s) => `${s.label} ${s.time}`).join(", ")}`}>
      <div className="relative flex h-1 gap-1">
        {segs.map((s) => {
          const a = new Date(s.start).getTime(), b = new Date(s.end).getTime();
          const fill = n >= b ? 1 : n <= a ? 0 : (n - a) / (b - a);
          const isNow = fill > 0 && fill < 1;
          return (
            <span key={s.id} style={{ flexGrow: b - a }} className="relative overflow-hidden rounded-full bg-line">
              <span className={clsx("absolute inset-y-0 left-0 rounded-full", isNow ? "bg-sky-deep" : "bg-ink")} style={{ width: `${fill * 100}%` }} />
            </span>
          );
        })}
        <span className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-paper bg-sky-deep" style={{ left: `${pos * 100}%` }} aria-hidden />
      </div>
      <div className="mt-3 flex gap-1">
        {segs.map((s) => {
          const a = new Date(s.start).getTime(), b = new Date(s.end).getTime();
          const isNow = n >= a && n < b;
          return (
            <span key={s.id} style={{ flexGrow: b - a, flexBasis: 0 }} className={clsx("min-w-0 truncate text-[13px] leading-5", isNow ? "font-semibold text-ink" : "text-ink-3 max-sm:hidden")}>
              {s.label} <span className="font-normal text-ink-3">{s.time}</span>
            </span>
          );
        })}
      </div>
    </div>
  );
}
