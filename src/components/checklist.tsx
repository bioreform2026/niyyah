"use client";

import { useOptimistic, useRef, useState, useTransition } from "react";
import clsx from "clsx";
import { Check, Plus, X } from "lucide-react";
import { addChecklistItem, deleteChecklistItem, renameChecklistItem, toggleChecklistItem } from "@/lib/actions";

type Item = { id: string; text: string; done: boolean };

export function Checklist({ taskId, items, canEdit = true }: { taskId: string; items: Item[]; canEdit?: boolean }) {
  const [list, apply] = useOptimistic(items, (s, a: { type: "toggle" | "remove"; id: string } | { type: "add"; text: string }) =>
    a.type === "add" ? [...s, { id: `tmp-${s.length}`, text: a.text, done: false }]
      : a.type === "toggle" ? s.map((i) => (i.id === a.id ? { ...i, done: !i.done } : i))
      : s.filter((i) => i.id !== a.id));
  const [, start] = useTransition();
  const [text, setText] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const done = list.filter((i) => i.done).length;

  const add = () => {
    const t = text.trim();
    if (!t) return;
    setText("");
    start(async () => { apply({ type: "add", text: t }); await addChecklistItem(taskId, t); });
    input.current?.focus();
  };

  return (
    <section aria-labelledby="cl-h" className="mt-6">
      <div className="mb-2 flex items-center gap-3">
        <h2 id="cl-h" className="text-[19px] font-semibold tracking-[-0.02em]">Checklist</h2>
        {list.length > 0 && (
          <>
            <div className="h-1.5 w-28 overflow-hidden rounded-full bg-line-2"><div className="h-full bg-forest transition-[width]" style={{ width: `${(done / list.length) * 100}%` }} /></div>
            <span className="text-[13px] text-ink-3">{done} of {list.length}</span>
          </>
        )}
      </div>
      <ul className={canEdit ? "" : "pointer-events-none"}>
        {list.map((i) => (
          <li key={i.id} className="group flex items-center gap-3 rounded-md px-2 py-1.5 hover:bg-line-2/70">
            <button className="check !h-4 !w-4 !rounded" data-done={i.done} aria-label={i.done ? `Uncheck ${i.text}` : `Check ${i.text}`}
              onClick={() => !i.id.startsWith("tmp") && start(async () => { apply({ type: "toggle", id: i.id }); await toggleChecklistItem(i.id, !i.done); })}>
              {i.done && <Check size={11} strokeWidth={3} />}
            </button>
            <StepText item={i} />
            <button aria-label={`Remove ${i.text}`} className="btn btn-quiet h-6 px-1 can-hover:opacity-0 group-hover:opacity-100 focus:opacity-100"
              onClick={() => !i.id.startsWith("tmp") && start(async () => { apply({ type: "remove", id: i.id }); await deleteChecklistItem(i.id); })}><X size={13} /></button>
          </li>
        ))}
      </ul>
      {canEdit && <div className="mt-1 flex items-center gap-2 px-2">
        <Plus size={15} className="text-ink-3" />
        <input ref={input} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), add())}
          placeholder="Add a step and press Enter" aria-label="New checklist step" className="h-8 flex-1 bg-transparent outline-none placeholder:text-ink-3 focus-visible:outline-none" />
      </div>}
    </section>
  );
}

function StepText({ item }: { item: Item }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(item.text);
  const [shown, setShown] = useState(item.text);
  const [, start] = useTransition();
  const save = () => {
    setEditing(false);
    const t = text.trim();
    if (!t || t === shown || item.id.startsWith("tmp")) { setText(shown); return; }
    setShown(t);
    start(() => renameChecklistItem(item.id, t));
  };
  if (editing) return (
    <input autoFocus value={text} onChange={(e) => setText(e.target.value)} onBlur={save} aria-label="Rename step"
      onKeyDown={(e) => { if (e.key === "Enter") save(); if (e.key === "Escape") { setText(shown); setEditing(false); } }}
      className="h-7 flex-1 rounded border border-line bg-surface px-2 outline-none focus:border-forest-2" />
  );
  return (
    <button onClick={() => setEditing(true)} title="Click to rename" className={clsx("flex-1 cursor-text text-left", item.done && "text-ink-3 line-through decoration-ink-3/50")}>{shown}</button>
  );
}
