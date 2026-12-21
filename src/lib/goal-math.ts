/** Progress maths shared by the server and the interactive goals map, so both always agree. */

export type GSub = { id: string; number: number; title: string; done: boolean; assigneeId: string | null; creatorId: string };
export type GTask = { id: string; number: number; title: string; done: boolean; assigneeId: string | null; creatorId: string; subs: GSub[] };
export type GKr = { id: string; title: string; metric: string; start: number; target: number; current: number; unit: string | null; ownerId: string; weight?: number; tasks: GTask[] };
export type GObj = { id: string; title: string; ownerId: string; parentId: string | null; krs: GKr[] };

export const taskP = (t: GTask) => (t.done ? 1 : t.subs.length ? t.subs.filter((s) => s.done).length / t.subs.length : 0);

export function krP(k: GKr) {
  if (k.metric === "tasks") return k.tasks.length ? k.tasks.reduce((a, t) => a + taskP(t), 0) / k.tasks.length : 0;
  const span = k.target - k.start;
  if (!span) return k.current >= k.target ? 1 : 0;
  return Math.max(0, Math.min(1, (k.current - k.start) / span));
}

export const objP = (o: GObj) => { const w = o.krs.reduce((a, k) => a + (k.weight ?? 1), 0); return w ? o.krs.reduce((a, k) => a + krP(k) * (k.weight ?? 1), 0) / w : 0; };
export const overallP = (os: GObj[]) => (os.length ? os.reduce((a, o) => a + objP(o), 0) / os.length : 0);
export const ACCENTS = ["#0B7A5E", "#4B4FB8", "#D9730D", "#1F7A99", "#B5446E", "#6A8F2A", "#8A5A2B", "#7A4FB0"];
