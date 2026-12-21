"use client";

import { useEffect, useState, useTransition } from "react";
import clsx from "clsx";
import { Check, MessageSquareMore, Trash2 } from "lucide-react";
import { deleteTask, logHours, updateTask } from "@/lib/actions";
import type { Member, KrOption } from "@/lib/queries";
import type { Prayer } from "@/db/schema";
import { compose } from "./ui";
import { fmtHours } from "@/lib/time";

type T = { id: string; number: number; title: string; description: string | null; status: "todo" | "doing" | "done"; priority: string; assigneeId: string | null; dueDate: string | null; dueTime?: string | null; remindAt?: string | Date | null; block: Prayer | null; keyResultId: string | null; projectId: string | null; hours?: number };

export function TaskHeader({ t, canDelete, canEdit }: { t: T; canDelete: boolean; canEdit: boolean }) {
  const [title, setTitle] = useState(t.title);
  const [desc, setDesc] = useState(t.description ?? "");
  const [, start] = useTransition();
  const save = (patch: Partial<T>) => start(() => updateTask(t.id, patch as never));
  return (
    <div>
      <div className="flex items-start gap-3">
        <textarea value={title} rows={1} readOnly={!canEdit} onChange={(e) => setTitle(e.target.value)} onBlur={() => title.trim() && title !== t.title && save({ title: title.trim() })}
        onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), (e.target as HTMLTextAreaElement).blur())}
        className="min-w-0 flex-1 resize-none bg-transparent font-display text-[28px] font-semibold leading-[34px] tracking-[-0.03em] outline-none [field-sizing:content] md:text-[32px] md:leading-[38px]" aria-label="Title" />
        {canDelete && <button className="btn btn-quiet h-7 flex-none px-2 text-[13px]" onClick={() => confirm("Delete this task? This can't be undone.") && start(() => deleteTask(t.id))}><Trash2 size={14} /> Delete</button>}
      </div>
      <textarea value={desc} readOnly={!canEdit} onChange={(e) => setDesc(e.target.value)} onBlur={() => desc !== (t.description ?? "") && save({ description: desc })}
        placeholder="Add a description: context, links, what done looks like" rows={4}
        className="mt-2 w-full resize-none rounded-md bg-transparent p-2 -mx-2 text-ink outline-none hover:bg-line-2/60 focus:bg-surface focus:shadow-[0_0_0_1px_var(--color-line)] [field-sizing:content] min-h-24" aria-label="Description" />
    </div>
  );
}

export function TaskProps({ t: server, ownerName, subHours = 0, team, krs, projects, faith, meId, canEdit }: { t: T; ownerName?: string; subHours?: number; team: Member[]; krs: KrOption[]; projects: { id: string; name: string }[]; faith: boolean; meId: string; canEdit: boolean }) {
  // show the change immediately; the server catches up in the background
  const [t, setT] = useState(server);
  useEffect(() => setT(server), [server]);
  const [, start] = useTransition();
  const save = (patch: Partial<T>) => { setT((s) => ({ ...s, ...patch })); start(() => updateTask(t.id, patch as never)); };
  const blocks = faith
    ? [["fajr", "After Fajr"], ["dhuhr", "After Dhuhr"], ["asr", "After Asr"], ["maghrib", "After Maghrib"], ["isha", "After Isha"]]
    : [["fajr", "Morning"], ["dhuhr", "Midday"], ["asr", "Afternoon"], ["maghrib", "Evening"], ["isha", "Night"]];
  const assignee = team.find((u) => u.id === t.assigneeId);
  return (
    <>
    <fieldset disabled={!canEdit} className="space-y-4">
      {!canEdit && <p className="rounded-md bg-paper px-3 py-2 text-[13px] text-ink-2">Only {ownerName || "the people on this task"} can change this. You can still comment or ask for an update.</p>}
      <div className="grid grid-cols-3 gap-1 rounded-md bg-line-2 p-1" role="radiogroup" aria-label="Status">
        {([["todo", "To do"], ["doing", "In progress"], ["done", "Done"]] as const).map(([s, l]) => (
          <button key={s} role="radio" aria-checked={t.status === s} onClick={() => save({ status: s })}
            className={clsx("flex items-center justify-center gap-1 rounded-sm px-2 py-1.5 text-[13px] font-medium", t.status === s ? (s === "done" ? "bg-success-bold text-on-forest" : s === "doing" ? "bg-forest text-on-forest" : "bg-surface text-ink shadow-[var(--shadow-raised)]") : "text-ink-2 hover:bg-line-2")}>
            {s === "done" && t.status === "done" && <Check size={13} />}{l}
          </button>
        ))}
      </div>
      <Prop label="Assignee">
        <select className="field h-9 py-0" value={t.assigneeId ?? ""} onChange={(e) => save({ assigneeId: e.target.value })}>
          {team.map((u) => <option key={u.id} value={u.id}>{u.id === meId ? `${u.name} (me)` : u.name}</option>)}
        </select>
      </Prop>
      <Prop label="Due">
        <div className="grid grid-cols-[1fr_110px] gap-1.5">
          <input type="date" className="field h-9 py-0" value={t.dueDate ?? ""} onChange={(e) => save({ dueDate: e.target.value || null, ...(e.target.value ? {} : { dueTime: null }) })} aria-label="Due date" />
          <input type="time" className="field h-9 py-0" value={t.dueTime ?? ""} disabled={!t.dueDate} onChange={(e) => save({ dueTime: e.target.value || null })} aria-label="Due time" />
        </div>
        {t.dueTime && t.status !== "done" && <p className="mt-1 text-[12px] text-ink-3">You'll get a reminder at this time on your phone and in open browser tabs.</p>}
      </Prop>
      <Prop label="Part of day">
        <select className="field h-9 py-0" value={t.block ?? ""} onChange={(e) => save({ block: (e.target.value || null) as Prayer | null })}>
          <option value="">Anytime</option>
          {blocks.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </Prop>
      <Prop label="Priority">
        <select className="field h-9 py-0" value={t.priority} onChange={(e) => save({ priority: e.target.value })}>
          <option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option>
        </select>
      </Prop>
      <Prop label="Project">
        <select className="field h-9 py-0" value={t.projectId ?? ""} onChange={(e) => save({ projectId: e.target.value || null })}>
          <option value="">No project</option>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </Prop>
      <Prop label="Key result">
        <select className="field h-9 py-0" value={t.keyResultId ?? ""} onChange={(e) => save({ keyResultId: e.target.value || null })}>
          <option value="">None, one-time task</option>
          {krs.map((k) => <option key={k.id} value={k.id}>{k.quarter} · {k.title}</option>)}
        </select>
      </Prop>
      <TimeSpent id={t.id} hours={t.hours ?? 0} subHours={subHours} />
    </fieldset>
      {assignee && assignee.id !== meId && (
        <button className="btn btn-line mt-4 w-full justify-center" onClick={() => compose({ kind: "request", defaults: { reqType: "update", toId: assignee.id, taskId: t.id, keyResultId: t.keyResultId ?? "", title: `Update on BR-${t.number}: ${t.title}` } })}>
          <MessageSquareMore size={15} /> Ask {assignee.name.split(" ")[0]} for an update
        </button>
      )}
    </>
  );
}

function Prop({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block"><span className="mb-1 block text-[13px] text-ink-3">{label}</span>{children}</label>;
}



/** Time spent: one number, three quick buttons, and the total can be typed over if it's off. */
function TimeSpent({ id, hours: server, subHours }: { id: string; hours: number; subHours: number }) {
  const [h, setH] = useState(server);
  useEffect(() => setH(server), [server]);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [, start] = useTransition();
  const add = (x: number) => { setH((v) => Math.max(0, v + x)); start(async () => { const r = await logHours(id, { add: x }); setH(r.hours); }); };
  const setTotal = () => {
    setEditing(false);
    const n = Number(draft.replace(",", "."));
    if (!Number.isFinite(n) || n < 0) return;
    setH(n); start(async () => { const r = await logHours(id, { total: n }); setH(r.hours); });
  };
  return (
    <div>
      <span className="mb-1 block text-[13px] text-ink-3">Time spent</span>
      <div className="flex items-center gap-2">
        {editing ? (
          <input autoFocus inputMode="decimal" className="field h-9 w-20 py-0" value={draft} aria-label="Total hours"
            onChange={(e) => setDraft(e.target.value)} onBlur={setTotal} onKeyDown={(e) => { if (e.key === "Enter") setTotal(); if (e.key === "Escape") setEditing(false); }} />
        ) : (
          <button type="button" title="Click to type the total in hours" onClick={() => { setDraft(String(h)); setEditing(true); }}
            className="h-9 min-w-16 rounded-md px-2 text-left text-[17px] font-semibold tabular-nums hover:bg-line-2">{fmtHours(h)}</button>
        )}
        <div className="ml-auto flex gap-1">
          {([[0.25, "+15m"], [0.5, "+30m"], [1, "+1h"]] as const).map(([x, l]) => (
            <button key={l} type="button" className="btn btn-line h-8 px-2 text-[13px]" onClick={() => add(x)}>{l}</button>
          ))}
        </div>
      </div>
      {subHours > 0 && <p className="mt-1 text-[13px] text-ink-3">Plus {fmtHours(subHours)} in sub-tasks, {fmtHours(h + subHours)} in all</p>}
    </div>
  );
}
