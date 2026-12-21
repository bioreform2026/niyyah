"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Archive, Pencil, Plus, Trash2 } from "lucide-react";
import { Modal, ModalHead } from "./ui";
import { createProject, deleteProject, updateProject } from "@/lib/actions";

const COLORS = ["#0B7A5E", "#1F6B47", "#4B4FB8", "#AE2E24", "#206A83", "#9E4C00", "#5B7F24"];
type F = { name: string; description: string; leadId: string; color: string; status: "active" | "paused" | "done"; targetDate: string };

function Fields({ f, setF, team }: { f: F; setF: (f: F) => void; team: { id: string; name: string }[] }) {
  return (
    <div className="space-y-3 px-6 py-3">
      <label className="block"><span className="mb-1 block font-medium">Name</span><input autoFocus className="field" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="UAE hospitality launch" /></label>
      <label className="block"><span className="mb-1 block font-medium">What it's for</span><textarea rows={3} className="field resize-y" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></label>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <label className="block"><span className="mb-1 block text-[13px] text-ink-3">Lead</span><select className="field" value={f.leadId} onChange={(e) => setF({ ...f, leadId: e.target.value })}>{team.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
        <label className="block"><span className="mb-1 block text-[13px] text-ink-3">Status</span><select className="field" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as F["status"] })}><option value="active">Active</option><option value="paused">Paused</option><option value="done">Done</option></select></label>
        <label className="block"><span className="mb-1 block text-[13px] text-ink-3">Target date</span><input type="date" className="field" value={f.targetDate} onChange={(e) => setF({ ...f, targetDate: e.target.value })} /></label>
      </div>
      <div><span className="mb-1 block text-[13px] text-ink-3">Colour</span>
        <div className="flex gap-2" role="radiogroup" aria-label="Colour">
          {COLORS.map((c) => <button key={c} role="radio" aria-checked={f.color === c} aria-label={c} onClick={() => setF({ ...f, color: c })} className="h-7 w-7 rounded-sm ring-offset-2 aria-checked:ring-2 aria-checked:ring-focus" style={{ background: c }} />)}
        </div>
      </div>
    </div>
  );
}

export function NewProject({ team, meId }: { team: { id: string; name: string }[]; meId: string }) {
  const sp = useSearchParams();
  const router = useRouter();
  const blank: F = { name: "", description: "", leadId: meId, color: COLORS[0], status: "active", targetDate: "" };
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(blank);
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  useEffect(() => { if (sp.get("new") === "1") { setOpen(true); router.replace("/projects"); } }, [sp, router]);
  return (
    <>
      <button className="btn btn-line" onClick={() => setOpen(true)}><Plus size={16} /> Create project</button>
      <Modal open={open} onClose={() => setOpen(false)} label="Create project">
        <ModalHead title="Create project" onClose={() => setOpen(false)} />
        <Fields f={f} setF={setF} team={team} />
        {err && <p className="px-6 text-urgent">{err}</p>}
        <div className="flex justify-end gap-2 px-6 pb-5 pt-3">
          <button className="btn btn-quiet" onClick={() => setOpen(false)}>Cancel</button>
          <button className="btn btn-primary" disabled={pending} onClick={() => {
            if (!f.name.trim()) return setErr("Name the project.");
            start(async () => { const r = await createProject({ ...f, targetDate: f.targetDate || null }); setOpen(false); setF(blank); router.push(`/projects/${r.id}`); });
          }}>{pending ? "Creating…" : "Create"}</button>
        </div>
      </Modal>
    </>
  );
}

export function EditProject({ p, team }: { p: F & { id: string }; team: { id: string; name: string }[] }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState<F>(p);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <>
      <button className="btn btn-line" onClick={() => { setF(p); setOpen(true); }}><Pencil size={15} /> Edit</button>
      <Modal open={open} onClose={() => setOpen(false)} label="Edit project">
        <ModalHead title="Edit project" onClose={() => setOpen(false)} />
        <Fields f={f} setF={setF} team={team} />
        <div className="flex flex-wrap items-center gap-2 px-6 pb-5 pt-3">
          <button className="btn btn-quiet" disabled={pending} onClick={() => confirm("Archive this project? Its tasks stay, unlinked from the project list.") && start(async () => { await updateProject(p.id, { archived: true }); router.push("/projects"); })}><Archive size={15} /> Archive</button>
          <button className="btn btn-quiet hover:text-urgent" disabled={pending} onClick={() => confirm(`Delete “${p.name}” for good? Its tasks and docs stay, just without a project. This can't be undone.`) && start(async () => { await deleteProject(p.id); router.push("/projects"); })}><Trash2 size={15} /> Delete</button>
          <span className="flex-1" />
          <button className="btn btn-quiet" onClick={() => setOpen(false)}>Cancel</button>
          <button className="btn btn-primary" disabled={pending || !f.name.trim()} onClick={() => start(async () => { await updateProject(p.id, { ...f, targetDate: f.targetDate || null }); setOpen(false); })}>{pending ? "Saving…" : "Save changes"}</button>
        </div>
      </Modal>
    </>
  );
}
