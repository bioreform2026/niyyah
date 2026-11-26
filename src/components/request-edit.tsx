"use client";
import { useState, useTransition } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { Modal, ModalHead } from "./ui";
import { deleteRequest, updateRequest } from "@/lib/actions";

type R = { id: string; type: "ticket" | "update"; title: string; body: string | null; toId: string; priority: "low" | "normal" | "high" | "urgent"; dueDate: string | null };

export function RequestEdit({ r, team }: { r: R; team: { id: string; name: string }[] }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(r);
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  return (
    <div className="flex gap-1">
      <button className="btn btn-quiet h-7 px-2 text-[13px]" onClick={() => { setF(r); setErr(""); setOpen(true); }}><Pencil size={14} /> Edit</button>
      <button className="btn btn-quiet h-7 px-2 text-[13px]" onClick={() => confirm("Delete this request and its replies? This can't be undone.") && start(() => deleteRequest(r.id))}><Trash2 size={14} /> Delete</button>
      <Modal open={open} onClose={() => setOpen(false)} label="Edit request">
        <ModalHead title="Edit request" onClose={() => setOpen(false)} />
        <div className="space-y-3 px-5 py-4">
          <label className="block"><span className="mb-1 block font-medium">Title</span><input className="field" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
          <label className="block"><span className="mb-1 block font-medium">Details</span><textarea rows={4} className="field resize-y" value={f.body ?? ""} onChange={(e) => setF({ ...f, body: e.target.value })} /></label>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <label className="block"><span className="mb-1 block text-xs text-ink-3">Kind</span>
              <select className="field" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as R["type"] })}><option value="update">Update request</option><option value="ticket">Ticket</option></select></label>
            <label className="block"><span className="mb-1 block text-xs text-ink-3">To</span>
              <select className="field" value={f.toId} onChange={(e) => setF({ ...f, toId: e.target.value })}>{team.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
            <label className="block"><span className="mb-1 block text-xs text-ink-3">Priority</span>
              <select className="field" value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value as R["priority"] })}><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option></select></label>
            <label className="block"><span className="mb-1 block text-xs text-ink-3">Needed by</span>
              <input type="date" className="field" value={f.dueDate ?? ""} onChange={(e) => setF({ ...f, dueDate: e.target.value || null })} /></label>
          </div>
          {err && <p className="text-sm text-urgent">{err}</p>}
        </div>
        <div className="flex justify-end gap-2 border-t border-line-2 px-5 py-3">
          <button className="btn btn-quiet" onClick={() => setOpen(false)}>Cancel</button>
          <button className="btn btn-primary" disabled={pending} onClick={() => {
            if (!f.title.trim()) return setErr("Give the request a title.");
            start(async () => { await updateRequest(r.id, { title: f.title.trim(), body: f.body, toId: f.toId, priority: f.priority, dueDate: f.dueDate, type: f.type }); setOpen(false); });
          }}>{pending ? "Saving…" : "Save changes"}</button>
        </div>
      </Modal>
    </div>
  );
}
