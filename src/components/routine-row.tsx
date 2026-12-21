"use client";
import { useOptimistic, useState, useTransition } from "react";
import clsx from "clsx";
import { Pencil, Repeat, Trash2 } from "lucide-react";
import { deleteRoutine, updateRoutine } from "@/lib/actions";
import { Avatar, Modal, ModalHead } from "./ui";

const D = ["S", "M", "T", "W", "T", "F", "S"];
const DL = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

type Full = { id: string; title: string; days: string; monthDay: number | null; active: boolean; assigneeId: string; block: string | null; priority: string; keyResultId: string | null };

export function RoutineRow({ r, assignee, partOfDay, kr, canDelete, team, krs, faith }: {
  r: Full; assignee?: { name: string; color: string }; partOfDay: string; kr?: string | null; canDelete: boolean;
  team: { id: string; name: string }[]; krs: { id: string; title: string; quarter: string }[]; faith: boolean;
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
        <p className="text-[13px] text-ink-3">{partOfDay}{kr && <>, moves {kr}</>}</p>
      </div>
      {r.monthDay ? <span className="text-[13px] text-ink-2">Monthly on day {r.monthDay}</span> : (
        <div className="flex gap-1" role="group" aria-label="Days it runs">
          {D.map((l, i) => (
            <button key={i} onClick={() => toggleDay(i)} aria-pressed={state.days.includes(i)} aria-label={DL[i]}
              className={clsx("h-7 w-7 rounded-full text-[13px] font-medium", state.days.includes(i) ? "bg-forest text-on-forest" : "border border-line text-ink-3 hover:border-forest/40")}>{l}</button>
          ))}
        </div>
      )}
      <Avatar user={assignee} size={24} />
      <button role="switch" aria-checked={state.active} aria-label="Routine on"
        onClick={() => start(async () => { set({ active: !state.active }); await updateRoutine(r.id, { active: !state.active }); })}
        className={`relative h-5 w-9 flex-none rounded-full transition-colors ${state.active ? "bg-forest" : "bg-line"}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-[left] ${state.active ? "left-[18px]" : "left-0.5"}`} />
      </button>
      <EditRoutine r={r} team={team} krs={krs} faith={faith} />
      {canDelete && <button className="btn btn-quiet h-7 px-1.5" aria-label="Delete routine" onClick={() => confirm("Delete this routine? Tasks it already created stay.") && start(() => deleteRoutine(r.id))}><Trash2 size={14} /></button>}
    </div>
  );
}

function EditRoutine({ r, team, krs, faith }: { r: Full; team: { id: string; name: string }[]; krs: { id: string; title: string; quarter: string }[]; faith: boolean }) {
  const [open, setOpen] = useState(false);
  const init = { title: r.title, assigneeId: r.assigneeId, block: r.block ?? "", priority: r.priority, keyResultId: r.keyResultId ?? "" };
  const [f, setF] = useState(init);
  const [pending, start] = useTransition();
  const blocks = faith ? [["fajr", "After Fajr"], ["dhuhr", "After Dhuhr"], ["asr", "After Asr"], ["maghrib", "After Maghrib"], ["isha", "After Isha"]]
    : [["fajr", "Morning"], ["dhuhr", "Midday"], ["asr", "Afternoon"], ["maghrib", "Evening"], ["isha", "Night"]];
  return (
    <>
      <button className="btn btn-quiet h-7 px-1.5" aria-label="Edit routine" onClick={() => { setF(init); setOpen(true); }}><Pencil size={14} /></button>
      <Modal open={open} onClose={() => setOpen(false)} label="Edit routine">
        <ModalHead title="Edit routine" onClose={() => setOpen(false)} />
        <div className="space-y-3 px-6 py-3">
          <label className="block"><span className="mb-1 block font-medium">Title</span><input className="field" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
          <div className="grid grid-cols-3 gap-3">
            <label className="block"><span className="mb-1 block text-[13px] text-ink-3">Assignee</span><select className="field" value={f.assigneeId} onChange={(e) => setF({ ...f, assigneeId: e.target.value })}>{team.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
            <label className="block"><span className="mb-1 block text-[13px] text-ink-3">Part of day</span><select className="field" value={f.block} onChange={(e) => setF({ ...f, block: e.target.value })}><option value="">Anytime</option>{blocks.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
            <label className="block"><span className="mb-1 block text-[13px] text-ink-3">Priority</span><select className="field" value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value })}><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option></select></label>
          </div>
          <label className="block"><span className="mb-1 block text-[13px] text-ink-3">Key result</span><select className="field" value={f.keyResultId} onChange={(e) => setF({ ...f, keyResultId: e.target.value })}><option value="">None</option>{krs.map((k) => <option key={k.id} value={k.id}>{k.quarter} · {k.title}</option>)}</select></label>
          <p className="text-[13px] text-ink-3">Changes apply from the next day it runs. Tasks it already created stay as they are.</p>
        </div>
        <div className="flex justify-end gap-2 px-6 pb-5 pt-3">
          <button className="btn btn-quiet" onClick={() => setOpen(false)}>Cancel</button>
          <button className="btn btn-primary" disabled={pending || !f.title.trim()} onClick={() => start(async () => {
            await updateRoutine(r.id, { title: f.title.trim(), assigneeId: f.assigneeId, block: (f.block || null) as never, priority: f.priority as never, keyResultId: f.keyResultId || null });
            setOpen(false);
          })}>{pending ? "Saving…" : "Save changes"}</button>
        </div>
      </Modal>
    </>
  );
}
