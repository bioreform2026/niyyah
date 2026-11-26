"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { Modal, ModalHead } from "./ui";
import { checkInKeyResult, createKeyResult, createObjective, deleteKeyResult, deleteObjective } from "@/lib/actions";
import type { Member } from "@/lib/queries";

function Footer({ onCancel, pending, label, onSave }: { onCancel: () => void; pending: boolean; label: string; onSave: () => void }) {
  return (
    <div className="flex justify-end gap-2 border-t border-line-2 px-5 py-3">
      <button className="btn btn-quiet" onClick={onCancel}>Cancel</button>
      <button className="btn btn-primary" disabled={pending} onClick={onSave}>{pending ? "Saving…" : label}</button>
    </div>
  );
}
const L = ({ label, children }: { label: string; children: React.ReactNode }) => <label className="block"><span className="mb-1 block font-medium">{label}</span>{children}</label>;

export function NewObjective({ quarter, team, meId }: { quarter: string; team: Member[]; meId: string }) {
  const sp = useSearchParams();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ title: "", description: "", ownerId: meId });
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  useEffect(() => { if (sp.get("new") === "1") { setOpen(true); router.replace("/okrs"); } }, [sp, router]);
  return (
    <>
      <button className="btn btn-primary" onClick={() => setOpen(true)}><Plus size={15} /> New objective</button>
      <Modal open={open} onClose={() => setOpen(false)} label="New objective">
        <ModalHead title={`New objective for ${quarter.replace("-", " ")}`} onClose={() => setOpen(false)} />
        <div className="space-y-3 px-5 py-4">
          <L label="Objective"><input autoFocus className="field" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Win the first 10 UAE hospitality accounts" /></L>
          <L label="Why it matters (optional)"><textarea rows={2} className="field resize-none" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></L>
          <L label="Owner"><select className="field" value={f.ownerId} onChange={(e) => setF({ ...f, ownerId: e.target.value })}>{team.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></L>
          {err && <p className="text-sm text-urgent">{err}</p>}
        </div>
        <Footer onCancel={() => setOpen(false)} pending={pending} label="Create objective" onSave={() => {
          if (!f.title.trim()) return setErr("Write the objective first.");
          start(async () => { await createObjective({ ...f, quarter }); setOpen(false); setF({ title: "", description: "", ownerId: meId }); });
        }} />
      </Modal>
    </>
  );
}

export function AddKeyResult({ objectiveId, team, meId }: { objectiveId: string; team: Member[]; meId: string }) {
  const [open, setOpen] = useState(false);
  const blank = { title: "", ownerId: meId, metric: "number" as "number" | "percent" | "currency" | "tasks", startValue: "0", targetValue: "", unit: "" };
  const [f, setF] = useState(blank);
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  return (
    <>
      <button className="btn btn-quiet h-8 px-2 text-[13px]" onClick={() => setOpen(true)}><Plus size={14} /> Add key result</button>
      <Modal open={open} onClose={() => setOpen(false)} label="New key result">
        <ModalHead title="New key result" onClose={() => setOpen(false)} />
        <div className="space-y-3 px-5 py-4">
          <L label="Key result"><input autoFocus className="field" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Signed purchase orders from UAE hotels" /></L>
          <div className="grid grid-cols-2 gap-3">
            <L label="Owner"><select className="field" value={f.ownerId} onChange={(e) => setF({ ...f, ownerId: e.target.value })}>{team.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></L>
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
        <div className="space-y-4 px-5 py-4">
          <p className="text-ink-2">{kr.title}</p>
          <L label={`Where are we now? Target is ${kr.targetValue}${kr.metric === "percent" ? "%" : kr.unit ? ` ${kr.unit}` : ""}`}>
            <input autoFocus inputMode="decimal" className="field" value={v} onChange={(e) => setV(e.target.value)} />
          </L>
          <div>
            <p className="mb-1 font-medium">How confident are you we'll hit it?</p>
            <div className="flex gap-1" role="radiogroup">
              {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                <button key={n} role="radio" aria-checked={c === n} onClick={() => setC(n)}
                  className={`h-8 flex-1 rounded border text-[13px] ${c === n ? (n <= 4 ? "border-urgent bg-urgent text-white" : n <= 6 ? "border-high bg-high text-white" : "border-forest bg-forest text-white") : "border-line hover:bg-line-2"}`}>{n}</button>
              ))}
            </div>
            <p className="mt-1 flex justify-between text-xs text-ink-3"><span>Unlikely</span><span>Certain</span></p>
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
  return <button aria-label="Delete key result" className="btn btn-quiet h-7 px-1.5 opacity-0 group-hover:opacity-100 focus:opacity-100" onClick={() => confirm("Delete this key result? Linked tasks stay, unlinked.") && start(() => deleteKeyResult(id))}><Trash2 size={14} /></button>;
}
export function DeleteObjective({ id }: { id: string }) {
  const [, start] = useTransition();
  return <button className="btn btn-quiet h-7 px-2 text-[13px]" onClick={() => confirm("Delete this objective and its key results?") && start(() => deleteObjective(id))}><Trash2 size={14} /> Delete</button>;
}
