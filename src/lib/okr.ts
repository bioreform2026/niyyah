import type { KeyResult } from "@/db/schema";

/** done: tasks fully done; weighted: done plus partial credit for sub-tasks finished. */
export type TaskTally = { total: number; done: number; weighted?: number; hours?: number };

/** 0..1 progress for a key result. Task-metric KRs move as linked tasks get done. */
export function krProgress(kr: KeyResult, tally?: TaskTally) {
  if (kr.metric === "tasks") return tally && tally.total ? (tally.weighted ?? tally.done) / tally.total : 0;
  const span = kr.targetValue - kr.startValue;
  if (!span) return kr.currentValue >= kr.targetValue ? 1 : 0;
  return Math.max(0, Math.min(1, (kr.currentValue - kr.startValue) / span));
}

export function fmtMetric(kr: Pick<KeyResult, "metric" | "unit">, v: number) {
  const n = Number.isInteger(v) ? v.toLocaleString("en-IN") : v.toLocaleString("en-IN", { maximumFractionDigits: 1 });
  if (kr.metric === "percent") return `${n}%`;
  if (kr.metric === "currency") return `${kr.unit || "₹"}${n}`;
  return kr.unit ? `${n} ${kr.unit}` : n;
}

/** Where progress should be by now in the quarter, 0..1. */
export function quarterElapsed(quarter: string, now = new Date()) {
  const [y, q] = quarter.split("-Q").map(Number);
  const start = Date.UTC(y, (q - 1) * 3, 1);
  const end = Date.UTC(y, q * 3, 1);
  return Math.max(0, Math.min(1, (now.getTime() - start) / (end - start)));
}

export function health(progress: number, expected: number, confidence: number) {
  if (progress >= 1) return "done" as const;
  if (confidence <= 4 || progress < expected - 0.25) return "risk" as const;
  if (progress < expected - 0.1 || confidence <= 6) return "watch" as const;
  return "track" as const;
}
