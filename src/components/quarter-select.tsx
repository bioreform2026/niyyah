"use client";
import { useRouter } from "next/navigation";

/** Pick any quarter: earlier ones to fill in after the fact, the next two to plan ahead. */
export function QuarterSelect({ all, quarter, current, view }: { all: string[]; quarter: string; current: string; view: string }) {
  const router = useRouter();
  const label = (q: string) => `${q.replace("-", " ")}${q === current ? " (this quarter)" : q < current ? " (past)" : " (ahead)"}`;
  return (
    <select aria-label="Quarter" className="field h-10 min-h-10 w-auto rounded-full py-0 pr-9 text-[14px] font-medium" value={quarter}
      onChange={(e) => router.push(`/goals?q=${e.target.value}&view=${view}`)}>
      {all.map((q) => <option key={q} value={q}>{label(q)}</option>)}
    </select>
  );
}
