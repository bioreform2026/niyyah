"use client";
import { useEffect, useState, useTransition } from "react";
import { updateTask } from "@/lib/actions";

/**
 * The intention behind a piece of work, in one line. It's the app's name: before the how,
 * the why. Shown again when you focus on the task and when you finish it.
 */
export function NiyyahLine({ id, value, canEdit, faith }: { id: string; value: string | null; canEdit: boolean; faith: boolean }) {
  const [v, setV] = useState(value ?? "");
  const [editing, setEditing] = useState(false);
  const [, start] = useTransition();
  useEffect(() => setV(value ?? ""), [value]);
  const save = () => { setEditing(false); if ((value ?? "") !== v.trim()) start(async () => { await updateTask(id, { niyyah: v.trim() || null }); }); };
  const label = faith ? "Niyyah" : "Why it matters";
  if (!canEdit && !value) return null;
  return (
    <div className="mt-4 flex items-start gap-3 border-l-2 border-sky-deep pl-3">
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-medium text-ink-3">{label}{faith && <span className="font-arabic ml-2 text-[18px] leading-none" lang="ar">نِيَّة</span>}</p>
        {editing ? (
          <input autoFocus className="field mt-1 h-10 min-h-10" value={v} maxLength={300} onChange={(e) => setV(e.target.value)} onBlur={save}
            onKeyDown={(e) => { if (e.key === "Enter") save(); if (e.key === "Escape") { setV(value ?? ""); setEditing(false); } }}
            placeholder={faith ? "Bismillah. Who does this serve, and why does it matter?" : "Who does this serve, and why does it matter?"} />
        ) : v ? (
          <button type="button" disabled={!canEdit} onClick={() => setEditing(true)} className="mt-0.5 text-left text-[16px] leading-6">{v}</button>
        ) : (
          <button type="button" onClick={() => setEditing(true)} className="mt-0.5 text-left text-[15px] text-ink-3 hover:text-ink">{faith ? "Set an intention before you start. Who does this serve?" : "Add one line on why this matters"}</button>
        )}
      </div>
    </div>
  );
}
