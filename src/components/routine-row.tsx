"use client";
import { useOptimistic, useTransition } from "react";
import clsx from "clsx";
import { Repeat, Trash2 } from "lucide-react";
import { deleteRoutine, updateRoutine } from "@/lib/actions";
import { Avatar } from "./ui";

const D = ["S", "M", "T", "W", "T", "F", "S"];
const DL = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function RoutineRow({ r, assignee, partOfDay, kr, canDelete }: {
  r: { id: string; title: string; days: string; monthDay: number | null; active: boolean };
  assignee?: { name: string; color: string }; partOfDay: string; kr?: string | null; canDelete: boolean;
}) {
  const [state, set] = useOptimistic({ days: r.days.split(",").filter(Boolean).map(Number), active: r.active },
    (s, p: Partial<{ days: number[]; active: boolean }>) => ({ ...s, ...p }));
  const [, start] = useTransition();
  const toggleDay = (d: number) => {
    const days = state.days.includes(d) ? state.days.filter((x) => x !== d) : [...state.days, d];
    if (!days.length) return;
    start(async () => { set({ days }); await updateRoutine(r.id, { days }); });
  };
  return (
    <div className={clsx("flex flex-wrap items-center gap-3 border-b border-line-2 px-4 py-3 last:border-0", !state.active && "opacity-55")}>
      <Repeat size={15} className="flex-none text-ink-3" />
      <div className="min-w-48 flex-1">
        <p className="font-medium">{r.title}</p>
        <p className="text-xs text-ink-3">{partOfDay}{kr && <>, moves {kr}</>}</p>
      </div>
      {r.monthDay ? <span className="text-[13px] text-ink-2">Monthly on day {r.monthDay}</span> : (
        <div className="flex gap-1" role="group" aria-label="Days it runs">
          {D.map((l, i) => (
            <button key={i} onClick={() => toggleDay(i)} aria-pressed={state.days.includes(i)} aria-label={DL[i]}
              className={clsx("h-7 w-7 rounded-full text-xs font-medium", state.days.includes(i) ? "bg-forest text-white" : "border border-line text-ink-3 hover:border-forest/40")}>{l}</button>
          ))}
        </div>
      )}
      <Avatar user={assignee} size={24} />
      <button role="switch" aria-checked={state.active} aria-label="Routine on"
        onClick={() => start(async () => { set({ active: !state.active }); await updateRoutine(r.id, { active: !state.active }); })}
        className={`relative h-5 w-9 flex-none rounded-full transition-colors ${state.active ? "bg-forest" : "bg-line"}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-[left] ${state.active ? "left-[18px]" : "left-0.5"}`} />
      </button>
      {canDelete && <button className="btn btn-quiet h-7 px-1.5" aria-label="Delete routine" onClick={() => confirm("Delete this routine? Tasks it already created stay.") && start(() => deleteRoutine(r.id))}><Trash2 size={14} /></button>}
    </div>
  );
}
