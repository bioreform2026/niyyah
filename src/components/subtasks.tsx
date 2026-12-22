"use client";
import { LogTimeDialog } from "./log-time";
import { fmtHours } from "@/lib/time";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { Timer, Check, GripVertical, Pencil, Plus, Trash2 } from "lucide-react";
import { createTask, deleteTask, reorderSubtasks, toggleTask, updateTask } from "@/lib/actions";
import { parseQuick } from "@/lib/quick";
import { Avatar, ProgressRing, toast } from "./ui";
import { buzz } from "@/lib/native";

export type Sub = { id: number | string; taskId: string; number: number; title: string; done: boolean; assigneeId: string | null; dueLabel: string | null; overdue: boolean; mine: boolean; hours?: number };
type Person = { id: string; name: string; email: string; color: string };

export function Subtasks({ parentId, parentDone, items, team, today, canEdit, checklist }: {
  parentId: string; parentDone: boolean; items: Sub[]; team: Person[]; today: string; canEdit: boolean; checklist: { done: number; total: number };
}) {
  const [logFor, setLogFor] = useState<Sub | null>(null);
  const router = useRouter();
  const [list, setList] = useState(items);
  useEffect(() => setList(items), [items]);
  const [text, setText] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [drag, setDrag] = useState<string | null>(null);
  const [, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  const done = list.filter((s) => s.done).length + checklist.done;
  const total = list.length + checklist.total;
  const pct = total ? done / total : parentDone ? 1 : 0;
  const byId = new Map(team.map((u) => [u.id, u]));

  const toggle = (s: Sub) => {
    setList((l) => l.map((x) => (x.taskId === s.taskId ? { ...x, done: !x.done } : x)));
    if (!s.done) buzz();
    start(async () => {
      const r = await toggleTask(s.taskId);
      if (r?.parentReady && !parentDone) toast({ text: "Every sub-task is done. Close the main task too?", action: { label: "Mark done", run: () => updateTask(parentId, { status: "done" }).then(() => router.refresh()) } });
    });
  };
  const add = () => {
    const raw = text.trim();
    if (!raw) return;
    const p = parseQuick(raw, { today, nowMinutes: new Date().getHours() * 60 + new Date().getMinutes(), team, projects: [], faith: false });
    const tmp = `tmp-${Date.now()}`;
    setList((l) => [...l, { id: tmp, taskId: tmp, number: 0, title: p.title || raw, done: false, assigneeId: p.assigneeId ?? null, dueLabel: null, overdue: false, mine: true }]);
    setText("");
    input.current?.focus();
    start(async () => {
      try { await createTask({ title: p.title || raw, parentId, assigneeId: p.assigneeId, priority: (p.priority ?? "normal") as "normal", dueDate: p.dueDate ?? null, dueTime: p.dueTime ?? null }); router.refresh(); }
      catch (e) { setList((l) => l.filter((x) => x.taskId !== tmp)); toast({ text: e instanceof Error ? e.message : "Couldn't add that", tone: "error" }); }
    });
  };
  const rename = (s: Sub, title: string) => {
    setEditing(null);
    const t = title.trim();
    if (!t || t === s.title) return;
    setList((l) => l.map((x) => (x.taskId === s.taskId ? { ...x, title: t } : x)));
    start(() => updateTask(s.taskId, { title: t }));
  };
  const reassign = (s: Sub, assigneeId: string) => {
    setList((l) => l.map((x) => (x.taskId === s.taskId ? { ...x, assigneeId } : x)));
    start(() => updateTask(s.taskId, { assigneeId }));
  };
  const remove = (s: Sub) => {
    if (!confirm(`Delete the sub-task “${s.title}”?`)) return;
    setList((l) => l.filter((x) => x.taskId !== s.taskId));
    start(async () => { await deleteTask(s.taskId, { stay: true }); toast({ text: "Sub-task deleted" }); });
  };
  const dropOn = (target: string) => {
    if (!drag || drag === target) return;
    const ids = list.map((x) => x.taskId);
    const from = ids.indexOf(drag); const to = ids.indexOf(target);
    const next = [...list]; const [m] = next.splice(from, 1); next.splice(to, 0, m);
    setList(next); setDrag(null);
    start(() => reorderSubtasks(parentId, next.map((x) => x.taskId)));
  };

  return (
    <section aria-labelledby="sub-h" className="mt-10">
      <LogTimeDialog open={!!logFor} onClose={() => setLogFor(null)} taskId={logFor?.taskId ?? ""} title={logFor?.title ?? ""}
        onSaved={(h) => setList((xs) => xs.map((x) => (x.taskId === logFor?.taskId ? { ...x, hours: h } : x)))} />
      <div className="flex items-center gap-3 border-b border-line pb-2">
        <h2 id="sub-h" className="text-[19px] font-semibold tracking-[-0.02em]">Sub-tasks</h2>
        <span className="text-[15px] text-ink-3">{total ? `${done} of ${total} done` : "Break this into pieces anyone can pick up"}</span>
        {total > 0 && <span className="ml-auto h-1 w-28 overflow-hidden rounded-full bg-line" aria-hidden><span className="block h-full rounded-full bg-success transition-[width] duration-500" style={{ width: `${pct * 100}%` }} /></span>}
      </div>
      <ul>
        {list.map((s) => {
          const who = s.assigneeId ? byId.get(s.assigneeId) : undefined;
          return (
            <li key={s.taskId} draggable={canEdit && !editing} onDragStart={() => setDrag(s.taskId)} onDragOver={(e) => e.preventDefault()} onDrop={() => dropOn(s.taskId)}
              className={clsx("group flex min-h-12 items-center gap-2.5 border-b border-line-2", drag === s.taskId && "opacity-40")}>
              {canEdit && <GripVertical size={14} className="flex-none cursor-grab text-ink-3/50 can-hover:opacity-0 group-hover:opacity-100" aria-hidden />}
              <button className="check relative before:absolute before:-inset-3 before:content-['']" data-done={s.done} disabled={!s.mine || s.taskId.startsWith("tmp")} title={s.mine ? undefined : "Only the person who made it or the person doing it can tick this"} onClick={() => toggle(s)} aria-label={s.done ? "Mark as not done" : "Mark as done"}>
                {s.done && <Check size={12} strokeWidth={3} />}
              </button>
              {editing === s.taskId ? (
                <input autoFocus defaultValue={s.title} className="field h-8 flex-1 py-0" aria-label="Sub-task title"
                  onBlur={(e) => rename(s, e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") rename(s, e.currentTarget.value); if (e.key === "Escape") setEditing(null); }} />
              ) : s.number ? (
                <Link href={`/tasks/${s.number}`} className={clsx("min-w-0 flex-1 truncate hover:underline", s.done && "text-ink-3 line-through decoration-ink-3/50")}>{s.title}</Link>
              ) : <span className="min-w-0 flex-1 truncate text-ink-3">{s.title}</span>}
              {s.dueLabel && <span className={clsx("flex-none text-[13px]", s.overdue && !s.done ? "font-medium text-warn-text" : "text-ink-3")}>{s.dueLabel}</span>}
              {s.mine && !s.taskId.startsWith("tmp") ? (
                <button className={clsx("flex h-8 flex-none items-center gap-1 rounded-[8px] px-1.5 text-[13px] tabular-nums hover:bg-surface-2", s.hours ? "text-ink-2" : "w-8 justify-center text-ink-3")}
                  onClick={() => setLogFor(s)} aria-label={s.hours ? `${fmtHours(s.hours)} spent on ${s.title}. Log minutes` : `Log minutes on ${s.title}`} title="Log minutes">
                  <Timer size={14} />{s.hours ? fmtHours(s.hours) : null}
                </button>
              ) : s.hours ? <span className="flex-none text-[13px] tabular-nums text-ink-3">{fmtHours(s.hours)}</span> : null}
              <label className="relative flex-none cursor-pointer" title={who ? `Assigned to ${who.name}` : "Unassigned"}>
                <Avatar user={who} size={22} />
                {s.mine && <select className="absolute inset-0 opacity-0" value={s.assigneeId ?? ""} onChange={(e) => reassign(s, e.target.value)} aria-label="Assignee">
                  {team.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                </select>}
              </label>
              {s.mine && !s.taskId.startsWith("tmp") && (
                <span className="flex flex-none gap-0.5 can-hover:opacity-0 group-hover:opacity-100 md:focus-within:opacity-100">
                  <button className="btn btn-quiet h-7 w-7 px-0" onClick={() => setEditing(s.taskId)} aria-label={`Rename ${s.title}`}><Pencil size={13} /></button>
                  <button className="btn btn-quiet h-7 w-7 px-0 hover:text-urgent" onClick={() => remove(s)} aria-label={`Delete ${s.title}`}><Trash2 size={13} /></button>
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {canEdit && (
        <div className="flex items-center gap-2 border-t border-line px-3 py-2">
          <Plus size={16} className="flex-none text-ink-3" />
          <input ref={input} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && add()}
            placeholder="Add a sub-task, e.g. “get quote from printer fri @azhar”" className="h-9 min-w-0 flex-1 bg-transparent outline-none placeholder:text-ink-3/70 bare-input" aria-label="New sub-task" />
          {text && <button className="btn btn-primary h-8" onClick={add}>Add</button>}
        </div>
      )}
    </section>
  );
}
