"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Archive, Pencil, Plus, Trash2 } from "lucide-react";
import { Modal, ModalHead } from "./ui";
import { deleteCheckin, editCheckin, checkInKeyResult, createKeyResult, createObjective, deleteKeyResult, deleteObjective, updateKeyResult, updateObjective } from "@/lib/actions";
import type { Member } from "@/lib/queries";

function Footer({ onCancel, pending, label, onSave }: { onCancel: () => void; pending: boolean; label: string; onSave: () => void }) {
  return (
    <div className="flex justify-end gap-2 px-6 pb-5 pt-3">
      <button className="btn btn-quiet" onClick={onCancel}>Cancel</button>
      <button className="btn btn-primary" disabled={pending} onClick={onSave}>{pending ? "Saving…" : label}</button>
    </div>
  );
}
const L = ({ label, children }: { label: string; children: React.ReactNode }) => <label className="block"><span className="mb-1 block font-medium">{label}</span>{children}</label>;

type ObjOpt = { id: string; title: string };
function Supports({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: ObjOpt[] }) {
  if (!options.length) return null;
  return <L label="Supports (optional)"><select className="field" value={value} onChange={(e) => onChange(e.target.value)}><option value="">Nothing, this is a top-level objective</option>{options.map((o) => <option key={o.id} value={o.id}>{o.title}</option>)}</select></L>;
}

export function NewObjective({ quarter, team, meId, parents = [], personal = false, ownerId, admin = false }: { quarter: string; team: Member[]; meId: string; parents?: ObjOpt[]; personal?: boolean; ownerId?: string; admin?: boolean }) {
  const sp = useSearchParams();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ title: "", description: "", ownerId: ownerId ?? meId, parentId: "" });
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  useEffect(() => { if (sp.get("new") === "1") { setOpen(true); router.replace("/goals"); } }, [sp, router]);
  return (
    <>
      <button className="btn btn-line" onClick={() => setOpen(true)}><Plus size={15} /> {personal ? "New personal goal" : "New team objective"}</button>
      <Modal open={open} onClose={() => setOpen(false)} label="New objective">
        <ModalHead title={personal ? `New personal goal for ${quarter.replace("-", " ")}` : `New team objective for ${quarter.replace("-", " ")}`} onClose={() => setOpen(false)} />
        <div className="space-y-3 px-6 py-3">
          <L label="Objective"><input autoFocus className="field" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Win the first 10 UAE hospitality accounts" /></L>
          <L label="Why it matters (optional)"><textarea rows={2} className="field resize-none" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></L>
          {personal
            ? <p className="rounded-md bg-paper px-3 py-2 text-[14px] text-ink-2">Only {f.ownerId === meId ? "you" : team.find((u) => u.id === f.ownerId)?.name.split(" ")[0]} and admins can see this. Its progress counts on its own and never changes the team's numbers.</p>
            : <>
                <L label="Owner"><select className="field" value={f.ownerId} onChange={(e) => setF({ ...f, ownerId: e.target.value })}>{team.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></L>
                <Supports value={f.parentId} onChange={(v) => setF({ ...f, parentId: v })} options={parents} />
              </>}
          {err && <p className="text-sm text-urgent">{err}</p>}
        </div>
        <Footer onCancel={() => setOpen(false)} pending={pending} label="Create objective" onSave={() => {
          if (!f.title.trim()) return setErr("Write the objective first.");
          start(async () => { await createObjective({ ...f, parentId: f.parentId || null, quarter, scope: personal ? "personal" : "team" }); setOpen(false); setF({ title: "", description: "", ownerId: ownerId ?? meId, parentId: "" }); });
        }} />
      </Modal>
    </>
  );
}

export function AddKeyResult({ objectiveId, team, meId, fixedOwner }: { objectiveId: string; team: Member[]; meId: string; fixedOwner?: string }) {
  const [open, setOpen] = useState(false);
  const blank = { title: "", ownerId: fixedOwner ?? meId, metric: "number" as "number" | "percent" | "currency" | "tasks", startValue: "0", targetValue: "", unit: "" };
  const [f, setF] = useState(blank);
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  return (
    <>
      <button className="btn btn-quiet h-8 px-2 text-[13px]" onClick={() => setOpen(true)}><Plus size={14} /> Add key result</button>
      <Modal open={open} onClose={() => setOpen(false)} label="New key result">
        <ModalHead title="New key result" onClose={() => setOpen(false)} />
        <div className="space-y-3 px-6 py-3">
          <L label="Key result"><input autoFocus className="field" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Signed purchase orders from UAE hotels" /></L>
          <div className="grid grid-cols-2 gap-3">
            {fixedOwner ? <div /> : <L label="Owner"><select className="field" value={f.ownerId} onChange={(e) => setF({ ...f, ownerId: e.target.value })}>{team.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></L>}
            <L label="Measured by">
              <select className="field" value={f.metric} onChange={(e) => setF({ ...f, metric: e.target.value as typeof f.metric })}>
                <option value="number">A number</option><option value="percent">A percentage</option><option value="currency">An amount of money</option><option value="tasks">Linked tasks done</option>
              </select>
            </L>
          </div>
          {f.metric === "tasks" ? (
            <p className="rounded-md bg-sage px-3 py-2 text-ink-2">Progress moves on its own as tasks linked to this key result are done.</p>
          ) : (
            <div className="grid grid-cols-3 gap-3">
              <L label="Start"><input inputMode="decimal" className="field" value={f.startValue} onChange={(e) => setF({ ...f, startValue: e.target.value })} /></L>
              <L label="Target"><input inputMode="decimal" className="field" value={f.targetValue} onChange={(e) => setF({ ...f, targetValue: e.target.value })} placeholder="10" /></L>
              <L label={f.metric === "currency" ? "Currency" : "Unit"}><input className="field" value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} placeholder={f.metric === "currency" ? "₹ or AED " : "hotels"} /></L>
            </div>
          )}
          {err && <p className="text-sm text-urgent">{err}</p>}
        </div>
        <Footer onCancel={() => setOpen(false)} pending={pending} label="Add key result" onSave={() => {
          if (!f.title.trim()) return setErr("Write the key result first.");
          if (f.metric !== "tasks" && !Number.isFinite(Number(f.targetValue))) return setErr("Set a numeric target.");
          if (f.metric !== "tasks" && f.targetValue === "") return setErr("Set a target.");
          start(async () => {
            await createKeyResult({ objectiveId, title: f.title, ownerId: f.ownerId, metric: f.metric, startValue: Number(f.startValue) || 0, targetValue: f.metric === "tasks" ? 1 : Number(f.targetValue), unit: f.unit || null });
            setOpen(false); setF(blank);
          });
        }} />
      </Modal>
    </>
  );
}

export function CheckIn({ kr }: { kr: { id: string; title: string; currentValue: number; targetValue: number; confidence: number; metric: string; unit: string | null } }) {
  const [open, setOpen] = useState(false);
  const [v, setV] = useState(String(kr.currentValue));
  const [c, setC] = useState(kr.confidence);
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  if (kr.metric === "tasks") return null;
  return (
    <>
      <button className="btn btn-line h-7 px-2 text-[13px]" onClick={() => setOpen(true)}>Check in</button>
      <Modal open={open} onClose={() => setOpen(false)} label="Check in" width={480}>
        <ModalHead title="Check in" onClose={() => setOpen(false)} />
        <div className="space-y-4 px-6 py-3">
          <p className="text-ink-2">{kr.title}</p>
          <L label={`Where are we now? Target is ${kr.targetValue}${kr.metric === "percent" ? "%" : kr.unit ? ` ${kr.unit}` : ""}`}>
            <input autoFocus inputMode="decimal" className="field" value={v} onChange={(e) => setV(e.target.value)} />
          </L>
          <div>
            <p className="mb-1 font-medium">How confident are you we'll hit it?</p>
            <div className="flex gap-1" role="radiogroup">
              {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                <button key={n} role="radio" aria-checked={c === n} onClick={() => setC(n)}
                  className={`h-8 flex-1 rounded border text-[13px] ${c === n ? (n <= 4 ? "border-urgent bg-urgent text-on-forest" : n <= 6 ? "border-high bg-high text-on-forest" : "border-forest bg-forest text-on-forest") : "border-line hover:bg-line-2"}`}>{n}</button>
              ))}
            </div>
            <p className="mt-1 flex justify-between text-[13px] text-ink-3"><span>Unlikely</span><span>Certain</span></p>
          </div>
          <L label="What changed? (optional)"><textarea rows={2} className="field resize-none" value={note} onChange={(e) => setNote(e.target.value)} /></L>
        </div>
        <Footer onCancel={() => setOpen(false)} pending={pending} label="Save check-in" onSave={() => start(async () => { await checkInKeyResult(kr.id, Number(v) || 0, c, note); setOpen(false); setNote(""); })} />
      </Modal>
    </>
  );
}

export function DeleteKr({ id }: { id: string }) {
  const [, start] = useTransition();
  return <button aria-label="Delete key result" className="btn btn-quiet h-7 px-1.5 can-hover:opacity-0 group-hover:opacity-100 focus:opacity-100" onClick={() => confirm("Delete this key result? Linked tasks stay, unlinked.") && start(() => deleteKeyResult(id))}><Trash2 size={14} /></button>;
}
export function DeleteObjective({ id }: { id: string }) {
  const [, start] = useTransition();
  return <button className="btn btn-quiet h-7 px-2 text-[13px]" onClick={() => confirm("Delete this objective and its key results?") && start(() => deleteObjective(id))}><Trash2 size={14} /> Delete</button>;
}

export function EditObjective({ o, team, canDelete, parents = [] }: { o: { id: string; title: string; description: string | null; ownerId: string; parentId: string | null }; team: Member[]; canDelete: boolean; parents?: ObjOpt[] }) {
  const [open, setOpen] = useState(false);
  const init = { title: o.title, description: o.description ?? "", ownerId: o.ownerId, parentId: o.parentId ?? "" };
  const [f, setF] = useState(init);
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  return (
    <>
      <button className="btn btn-quiet h-7 px-2 text-[13px]" onClick={() => { setF(init); setOpen(true); }}><Pencil size={14} /> Edit</button>
      <Modal open={open} onClose={() => setOpen(false)} label="Edit objective">
        <ModalHead title="Edit objective" onClose={() => setOpen(false)} />
        <div className="space-y-3 px-6 py-3">
          <L label="Objective"><input autoFocus className="field" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></L>
          <L label="Why it matters"><textarea rows={2} className="field resize-none" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></L>
          <L label="Owner"><select className="field" value={f.ownerId} onChange={(e) => setF({ ...f, ownerId: e.target.value })}>{team.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></L>
          <Supports value={f.parentId} onChange={(v) => setF({ ...f, parentId: v })} options={parents.filter((p) => p.id !== o.id)} />
          {err && <p className="text-sm text-urgent">{err}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2 px-6 pb-5 pt-3">
          <button className="btn btn-quiet" disabled={pending} onClick={() => confirm("Archive this objective? It leaves the OKR page but its history stays.") && start(async () => { await updateObjective(o.id, { archived: true }); setOpen(false); })}><Archive size={14} /> Archive</button>
          {canDelete && <button className="btn btn-quiet text-urgent" disabled={pending} onClick={() => confirm("Delete this objective and its key results? Linked tasks stay. This can't be undone.") && start(async () => { await deleteObjective(o.id); setOpen(false); })}><Trash2 size={14} /> Delete</button>}
          <span className="flex-1" />
          <button className="btn btn-quiet" onClick={() => setOpen(false)}>Cancel</button>
          <button className="btn btn-primary" disabled={pending} onClick={() => {
            if (!f.title.trim()) return setErr("Write the objective first.");
            start(async () => { await updateObjective(o.id, { title: f.title.trim(), description: f.description.trim() || null, ownerId: f.ownerId, parentId: f.parentId || null }); setOpen(false); });
          }}>{pending ? "Saving…" : "Save changes"}</button>
        </div>
      </Modal>
    </>
  );
}

type KR = { id: string; title: string; ownerId: string; metric: string; startValue: number; targetValue: number; unit: string | null };
type Ci = { id: string; value: number; confidence: number; note: string | null; createdAt: string; by?: string };

export function EditKeyResult({ kr, team, history }: { kr: KR; team: Member[]; history: Ci[] }) {
  const [open, setOpen] = useState(false);
  const init = { title: kr.title, ownerId: kr.ownerId, startValue: String(kr.startValue), targetValue: String(kr.targetValue), unit: kr.unit ?? "" };
  const [f, setF] = useState(init);
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const fmt = (v: number) => kr.metric === "percent" ? `${v}%` : kr.metric === "currency" ? `${kr.unit || "₹"}${v.toLocaleString("en-IN")}` : `${v.toLocaleString("en-IN")}${kr.unit ? ` ${kr.unit}` : ""}`;
  return (
    <>
      <button aria-label="Edit key result" className="btn btn-quiet h-7 px-1.5" onClick={() => { setF(init); setErr(""); setOpen(true); }}><Pencil size={14} /></button>
      <Modal open={open} onClose={() => setOpen(false)} label="Edit key result" width={600}>
        <ModalHead title="Edit key result" onClose={() => setOpen(false)} />
        <div className="space-y-3 px-6 py-3">
          <L label="Key result"><input className="field" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></L>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="col-span-2 sm:col-span-1"><L label="Owner"><select className="field" value={f.ownerId} onChange={(e) => setF({ ...f, ownerId: e.target.value })}>{team.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></L></div>
            {kr.metric !== "tasks" && <>
              <L label="Start"><input inputMode="decimal" className="field" value={f.startValue} onChange={(e) => setF({ ...f, startValue: e.target.value })} /></L>
              <L label="Target"><input inputMode="decimal" className="field" value={f.targetValue} onChange={(e) => setF({ ...f, targetValue: e.target.value })} /></L>
              <L label={kr.metric === "currency" ? "Currency" : "Unit"}><input className="field" value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} /></L>
            </>}
          </div>
          {err && <p className="text-sm text-urgent">{err}</p>}
          {kr.metric !== "tasks" && (
            <div>
              <p className="mb-1 font-medium">Check-in history</p>
              {history.length ? (
                <ol className="max-h-56 space-y-2 overflow-y-auto rounded-md border border-line-2 p-2">
                  {history.map((c) => (
                    <li key={c.id} className="group text-[13px]">
                      <div className="flex items-baseline gap-1">
                        <span className="min-w-0 flex-1">
                          <span className="font-medium">{fmt(c.value)}</span>
                          <span className="text-ink-3"> confidence {c.confidence}/10, {c.by ? `${c.by}, ` : ""}{new Date(c.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span>
                        </span>
                        <button className="text-ink-3 hover:text-ink can-hover:opacity-0 group-hover:opacity-100" aria-label="Edit note"
                          onClick={() => { const n = prompt("Note for this check-in", c.note ?? ""); if (n !== null) void editCheckin(c.id, { note: n }); }}><Pencil size={12} /></button>
                        <button className="text-ink-3 hover:text-urgent can-hover:opacity-0 group-hover:opacity-100" aria-label="Delete check-in"
                          onClick={() => confirm("Delete this check-in? The key result goes back to the one before it.") && void deleteCheckin(c.id)}><Trash2 size={12} /></button>
                      </div>
                      {c.note && <p className="text-ink-2">{c.note}</p>}
                    </li>
                  ))}
                </ol>
              ) : <p className="text-ink-3">No check-ins yet.</p>}
            </div>
          )}
        </div>
        <div className="flex justify-end gap-2 px-6 pb-5 pt-3">
          <button className="btn btn-quiet" onClick={() => setOpen(false)}>Cancel</button>
          <button className="btn btn-primary" disabled={pending} onClick={() => {
            if (!f.title.trim()) return setErr("Write the key result first.");
            if (kr.metric !== "tasks" && (!Number.isFinite(Number(f.targetValue)) || f.targetValue === "")) return setErr("Set a numeric target.");
            start(async () => {
              await updateKeyResult(kr.id, kr.metric === "tasks" ? { title: f.title, ownerId: f.ownerId }
                : { title: f.title, ownerId: f.ownerId, startValue: Number(f.startValue) || 0, targetValue: Number(f.targetValue), unit: f.unit || null });
              setOpen(false);
            });
          }}>{pending ? "Saving…" : "Save changes"}</button>
        </div>
      </Modal>
    </>
  );
}

export function RestoreObjective({ id }: { id: string }) {
  const [pending, start] = useTransition();
  return <button className="btn btn-line h-7 text-[13px]" disabled={pending} onClick={() => start(() => updateObjective(id, { archived: false }))}>Restore</button>;
}
