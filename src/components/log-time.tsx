"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { Pencil, Trash2 } from "lucide-react";
import { deleteTimeEntry, editTimeEntry, logTime } from "@/lib/actions";
import { fmtHours } from "@/lib/time";
import { Avatar, Modal, ModalHead, toast } from "./ui";

const QUICK = [5, 10, 15, 20, 30, 45, 60, 90];
const localToday = () => new Date().toLocaleDateString("en-CA");
const prettyDay = (d: string) => {
  const t = localToday();
  const y = new Date(Date.now() - 86400_000).toLocaleDateString("en-CA");
  if (d === t) return "Today";
  if (d === y) return "Yesterday";
  return new Date(`${d}T12:00:00`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
};

export type Entry = { id: string; minutes: number; day: string; note: string | null; user: { id: string; name: string; color: string } | null; mine: boolean };

/**
 * Log minutes on a task, for today or any earlier day. Opens from the task page, the time
 * button beside every task, and sub-tasks. Also used to edit an entry.
 */
export function LogTimeDialog({ open, onClose, taskId, title, entry, onSaved }: {
  open: boolean; onClose: () => void; taskId: string; title: string; entry?: Entry; onSaved?: (hours: number) => void;
}) {
  const router = useRouter();
  const [mins, setMins] = useState("");
  const [day, setDay] = useState(localToday());
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  useEffect(() => { if (open) { setMins(entry ? String(entry.minutes) : ""); setDay(entry?.day ?? localToday()); setNote(entry?.note ?? ""); setErr(""); } }, [open, entry]);
  const n = Math.round(Number(mins));
  const save = () => {
    if (!Number.isFinite(n) || n < 1) return setErr("Enter how many minutes, at least 1.");
    if (n > 24 * 60) return setErr("That's more than a whole day. Split it across days.");
    start(async () => {
      try {
        const r = entry ? await editTimeEntry(entry.id, { minutes: n, day, note: note || null }) : await logTime(taskId, { minutes: n, day, note: note || undefined });
        toast({ text: entry ? "Time entry updated" : `${fmtHours(n / 60)} logged${day !== localToday() ? ` for ${prettyDay(day)}` : ""}` });
        onSaved?.(r.hours); onClose(); router.refresh();
      } catch (e) { setErr((e as Error).message); }
    });
  };
  return (
    <Modal open={open} onClose={onClose} label={entry ? "Edit time" : "Log time"} width={460}>
      <ModalHead title={entry ? "Edit time" : "Log time"} onClose={onClose} />
      <div className="space-y-5 px-6 py-3">
        <p className="truncate text-ink-2">{title}</p>
        <div>
          <label htmlFor="lt-min" className="mb-1.5 block font-semibold">How many minutes?</label>
          <div className="relative">
            <input id="lt-min" autoFocus inputMode="numeric" className="field pr-20 text-[20px] font-semibold tabular-nums" value={mins} onChange={(e) => { setMins(e.target.value.replace(/[^\d]/g, "")); setErr(""); }}
              onKeyDown={(e) => { if (e.key === "Enter") save(); }} placeholder="25" />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-3">{n >= 60 ? fmtHours(n / 60) : "minutes"}</span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {QUICK.map((q) => <button key={q} type="button" className={clsx("chip h-8 text-[13px]", n === q && "chip-on")} onClick={() => { setMins(String(q)); setErr(""); }}>{q < 60 ? `${q} min` : fmtHours(q / 60)}</button>)}
          </div>
        </div>
        <label className="block">
          <span className="mb-1.5 block font-semibold">Which day?</span>
          <input type="date" className="field w-auto" max={localToday()} value={day} onChange={(e) => setDay(e.target.value || localToday())} />
          <span className="mt-1.5 block text-[13px] text-ink-3">Today, or any earlier day you forgot to log.</span>
        </label>
        <label className="block">
          <span className="mb-1.5 block font-semibold">What did you do? <span className="font-normal text-ink-3">(optional)</span></span>
          <input className="field" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="Call with the TSK buyer" />
        </label>
        {err && <p className="text-urgent" role="alert">{err}</p>}
      </div>
      <div className="flex justify-end gap-2 px-6 pb-6 pt-2">
        <button className="btn btn-quiet" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={pending} onClick={save}>{pending ? "Saving…" : entry ? "Save" : "Log time"}</button>
      </div>
    </Modal>
  );
}

/** Every time entry on a task: who, which day, how long, what. Edit or delete your own (or any, if the task is yours). */
export function TimeLog({ taskId, title, entries, canEdit }: { taskId: string; title: string; entries: Entry[]; canEdit: boolean }) {
  const router = useRouter();
  const [editing, setEditing] = useState<Entry | null>(null);
  const [, start] = useTransition();
  if (!entries.length) return null;
  return (
    <details className="group mt-3">
      <summary className="flex min-h-9 cursor-pointer list-none items-center gap-2 text-[14px] font-medium text-ink-2 hover:text-ink">
        <span className="transition-transform group-open:rotate-90" aria-hidden>›</span> Time log · {entries.length} {entries.length === 1 ? "entry" : "entries"}
      </summary>
      <ul className="mt-1">
        {entries.map((e) => (
          <li key={e.id} className="group/e flex min-h-11 items-center gap-3 border-b border-line-2 py-1.5 text-[14px] last:border-0">
            <span className="w-24 flex-none text-ink-3">{prettyDay(e.day)}</span>
            {e.user && <Avatar user={e.user} size={20} />}
            <span className="w-16 flex-none font-semibold tabular-nums">{fmtHours(e.minutes / 60)}</span>
            <span className="min-w-0 flex-1 truncate text-ink-2">{e.note}</span>
            {(e.mine || canEdit) && (
              <span className="flex flex-none gap-0.5 can-hover:opacity-0 group-hover/e:opacity-100">
                <button className="btn btn-quiet h-8 w-8 px-0" aria-label="Edit entry" onClick={() => setEditing(e)}><Pencil size={14} /></button>
                <button className="btn btn-quiet h-8 w-8 px-0 hover:text-urgent" aria-label="Delete entry" onClick={() => confirm(`Delete ${fmtHours(e.minutes / 60)} from ${prettyDay(e.day)}?`) && start(async () => { await deleteTimeEntry(e.id); toast({ text: "Time entry deleted" }); router.refresh(); })}><Trash2 size={14} /></button>
              </span>
            )}
          </li>
        ))}
      </ul>
      <LogTimeDialog open={!!editing} onClose={() => setEditing(null)} taskId={taskId} title={title} entry={editing ?? undefined} />
    </details>
  );
}
