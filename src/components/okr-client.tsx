"use client";
import clsx from "clsx";
import { KrForm, krProblem, krValues, type KrDraft, type Metric } from "./kr-form";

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

export function NewObjective({ quarter, quarters = [], team, meId, parents = [], personal = false, ownerId, admin = false }: { quarter: string; quarters?: string[]; team: Member[]; meId: string; parents?: ObjOpt[]; personal?: boolean; ownerId?: string; admin?: boolean }) {
  const sp = useSearchParams();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState(quarter);
  const [f, setF] = useState({ title: "", description: "", ownerId: ownerId ?? meId, parentId: "", niyyah: "" });
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  useEffect(() => { if (sp.get("new") === "1") { setOpen(true); router.replace("/goals"); } }, [sp, router]);
  return (
    <>
      <button className="btn btn-line" onClick={() => setOpen(true)}><Plus size={15} /> {personal ? "New objective for me" : "New team objective"}</button>
      <Modal open={open} onClose={() => setOpen(false)} label="New objective">
        <ModalHead title={personal ? `My new objective for ${q.replace("-", " ")}` : `New team objective for ${q.replace("-", " ")}`} onClose={() => setOpen(false)} />
        <div className="space-y-3 px-6 py-3">
          <L label="Objective"><input autoFocus className="field" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Win the first 10 UAE hospitality accounts" /></L>
          {quarters.length > 1 && (
            <L label="Which quarter?">
              <select className="field" value={q} onChange={(e) => setQ(e.target.value)}>
                {quarters.map((x) => <option key={x} value={x}>{x.replace("-", " ")}{x === quarter ? " (the one you're viewing)" : ""}</option>)}
              </select>
            </L>
          )}
          <L label="Why it matters (optional)"><textarea rows={2} className="field resize-none" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="What changes for the company or the customer when this is done" /></L>
          <L label="Niyyah, the intention behind it (optional)"><input className="field" value={f.niyyah} maxLength={300} onChange={(e) => setF({ ...f, niyyah: e.target.value })} placeholder="e.g. Honest work that keeps plastic out of the earth, for the sake of Allah" /></L>
          {personal
            ? <p className="rounded-md bg-paper px-3 py-2 text-[14px] text-ink-2">This is {f.ownerId === meId ? "your own" : `${team.find((u) => u.id === f.ownerId)?.name.split(" ")[0]}'s own`} OKR: the work you're individually responsible for this quarter. {f.ownerId === meId ? "You" : "They"} and admins see it, and its progress is counted separately from the team's.</p>
            : <>
                <L label="Owner"><select className="field" value={f.ownerId} onChange={(e) => setF({ ...f, ownerId: e.target.value })}>{team.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></L>
                <Supports value={f.parentId} onChange={(v) => setF({ ...f, parentId: v })} options={parents} />
              </>}
          {err && <p className="text-sm text-urgent">{err}</p>}
        </div>
        <Footer onCancel={() => setOpen(false)} pending={pending} label="Create objective" onSave={() => {
          if (!f.title.trim()) return setErr("Write the objective first.");
          start(async () => { await createObjective({ ...f, parentId: f.parentId || null, quarter: q, scope: personal ? "personal" : "team" }); if (q !== quarter) router.push(`/goals?q=${q}&view=${personal ? "mine" : "team"}`); setOpen(false); setF({ title: "", description: "", ownerId: ownerId ?? meId, parentId: "", niyyah: "" }); });
        }} />
      </Modal>
    </>
  );
}

export function AddKeyResult({ objectiveId, team, meId, fixedOwner }: { objectiveId: string; team: Member[]; meId: string; fixedOwner?: string }) {
  const [open, setOpen] = useState(false);
  const blank: KrDraft = { title: "", ownerId: fixedOwner ?? meId, metric: "number", startValue: "0", targetValue: "", unit: "", weight: 1 };
  const [f, setF] = useState(blank);
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  return (
    <>
      <button className="btn btn-quiet h-10 px-2.5 text-[14px]" onClick={() => setOpen(true)}><Plus size={16} /> Add key result</button>
      <Modal open={open} onClose={() => setOpen(false)} label="New key result" width={620}>
        <ModalHead title="New key result" onClose={() => setOpen(false)} />
        <div className="px-6 py-3">
          <KrForm d={f} set={(d) => { setF(d); setErr(""); }} team={team} fixedOwner={!!fixedOwner} />
          {err && <p className="mt-4 text-urgent" role="alert">{err}</p>}
        </div>
        <Footer onCancel={() => setOpen(false)} pending={pending} label="Add key result" onSave={() => {
          const p = krProblem(f); if (p) return setErr(p);
          start(async () => {
            await createKeyResult({ objectiveId, title: f.title, ownerId: f.ownerId, metric: f.metric, weight: f.weight, ...krValues(f) });
            setOpen(false); setF(blank);
          });
        }} />
      </Modal>
    </>
  );
}

export function CheckIn({ kr }: { kr: { id: string; title: string; currentValue: number; startValue?: number; targetValue: number; confidence: number; metric: string; unit: string | null } }) {
  const [open, setOpen] = useState(false);
  const [v, setV] = useState(String(kr.currentValue));
  const [c, setC] = useState(kr.confidence);
  const [note, setNote] = useState("");
  const today = new Date().toLocaleDateString("en-CA");
  const [day, setDay] = useState(today);
  const [pending, start] = useTransition();
  if (kr.metric === "tasks") return null;
  const unit = kr.metric === "percent" ? "%" : kr.metric === "currency" ? "" : kr.unit ?? "";
  const show = (x: number) => kr.metric === "currency" ? `${kr.unit || "₹"}${x.toLocaleString("en-IN")}` : `${x.toLocaleString("en-IN")}${kr.metric === "percent" ? "%" : unit ? ` ${unit}` : ""}`;
  const word = c <= 3 ? "Unlikely" : c <= 6 ? "Could go either way" : c <= 8 ? "Likely" : "Almost certain";
  return (
    <>
      <button className="btn btn-line h-9 px-3 text-[14px]" onClick={() => setOpen(true)}>Check in</button>
      <Modal open={open} onClose={() => setOpen(false)} label="Check in" width={520}>
        <ModalHead title="Weekly check-in" onClose={() => setOpen(false)} />
        <div className="space-y-6 px-6 py-3">
          <p className="text-[17px] font-medium">{kr.title}</p>
          {kr.metric === "milestone" ? (
            <div>
              <p className="mb-2 font-semibold">Has it happened?</p>
              <div className="seg w-full" role="radiogroup">
                <button type="button" role="radio" aria-checked={Number(v) < 1} aria-pressed={Number(v) < 1} className="flex-1 justify-center" onClick={() => setV("0")}>Not yet</button>
                <button type="button" role="radio" aria-checked={Number(v) >= 1} aria-pressed={Number(v) >= 1} className="flex-1 justify-center" onClick={() => setV("1")}>Done</button>
              </div>
            </div>
          ) : (
            <label className="block">
              <span className="mb-1.5 block font-semibold">Where are you now?</span>
              <span className="relative block">
                {kr.metric === "currency" && <span className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-3">{(kr.unit || "₹").trim()}</span>}
                <input autoFocus inputMode="decimal" className={clsx("field text-[20px] font-semibold tabular-nums", kr.metric === "currency" && "pl-12")} value={v} onChange={(e) => setV(e.target.value)} />
                {unit && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-3">{unit}</span>}
              </span>
              <span className="mt-1.5 block text-[14px] text-ink-3">Last time: {show(kr.currentValue)}. Target: {show(kr.targetValue)}.</span>
            </label>
          )}
          <div>
            <p className="font-semibold">How sure are you we'll get there by the end of the quarter?</p>
            <p className="mb-3 text-[14px] text-ink-3">Be honest; this is how the team spots trouble early.</p>
            <input type="range" min={1} max={10} step={1} value={c} onChange={(e) => setC(Number(e.target.value))} className="w-full accent-[var(--color-ink)]" aria-label="Confidence from 1 to 10" />
            <p className="mt-1 flex justify-between text-[14px]"><span className="text-ink-3">1 · not at all</span><b className={clsx("font-semibold", c <= 4 ? "text-urgent" : c <= 6 ? "text-warn-text" : "text-success")}>{c}/10 · {word}</b><span className="text-ink-3">10 · certain</span></p>
          </div>
          <label className="block"><span className="mb-1.5 block font-semibold">For which day?</span>
            <input type="date" className="field w-auto" max={today} value={day} onChange={(e) => setDay(e.target.value || today)} />
            <span className="mt-1.5 block text-[13px] text-ink-3">Today by default. Pick an earlier day to fill in a check-in you missed; it slots into the history in order.</span></label>
          <label className="block"><span className="mb-1.5 block font-semibold">What changed? <span className="font-normal text-ink-3">(optional)</span></span><textarea rows={2} className="field resize-none" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Two hotels signed; Jumeirah still deciding." /></label>
        </div>
        <Footer onCancel={() => setOpen(false)} pending={pending} label="Save check-in" onSave={() => start(async () => { await checkInKeyResult(kr.id, Number(String(v).replace(/,/g, "")) || 0, c, note, day); setOpen(false); setNote(""); setDay(today); })} />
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

export function EditObjective({ o, team, canDelete, parents = [] }: { o: { id: string; title: string; description: string | null; ownerId: string; parentId: string | null; niyyah?: string | null }; team: Member[]; canDelete: boolean; parents?: ObjOpt[] }) {
  const [open, setOpen] = useState(false);
  const init = { title: o.title, description: o.description ?? "", ownerId: o.ownerId, parentId: o.parentId ?? "", niyyah: o.niyyah ?? "" };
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
          <L label="Niyyah, the intention behind it"><input className="field" value={f.niyyah} maxLength={300} onChange={(e) => setF({ ...f, niyyah: e.target.value })} /></L>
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
            start(async () => { await updateObjective(o.id, { title: f.title.trim(), description: f.description.trim() || null, ownerId: f.ownerId, parentId: f.parentId || null, niyyah: f.niyyah.trim() || null }); setOpen(false); });
          }}>{pending ? "Saving…" : "Save changes"}</button>
        </div>
      </Modal>
    </>
  );
}

type KR = { id: string; title: string; ownerId: string; metric: string; startValue: number; targetValue: number; unit: string | null; weight?: number };
type Ci = { id: string; value: number; confidence: number; note: string | null; createdAt: string; by?: string };

export function EditKeyResult({ kr, team, history }: { kr: KR; team: Member[]; history: Ci[] }) {
  const [open, setOpen] = useState(false);
  const init: KrDraft = { title: kr.title, ownerId: kr.ownerId, metric: kr.metric as Metric, startValue: String(kr.startValue), targetValue: String(kr.targetValue), unit: kr.unit ?? "", weight: kr.weight ?? 1 };
  const [f, setF] = useState(init);
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const fmt = (v: number) => kr.metric === "percent" ? `${v}%` : kr.metric === "currency" ? `${kr.unit || "₹"}${v.toLocaleString("en-IN")}` : `${v.toLocaleString("en-IN")}${kr.unit ? ` ${kr.unit}` : ""}`;
  return (
    <>
      <button aria-label="Edit key result" className="btn btn-quiet h-9 w-9 px-0" onClick={() => { setF(init); setErr(""); setOpen(true); }}><Pencil size={14} /></button>
      <Modal open={open} onClose={() => setOpen(false)} label="Edit key result" width={620}>
        <ModalHead title="Edit key result" onClose={() => setOpen(false)} />
        <div className="space-y-3 px-6 py-3">
          <KrForm d={f} set={(d) => { setF(d); setErr(""); }} team={team} />
          {err && <p className="text-sm text-urgent">{err}</p>}
          {kr.metric !== "tasks" && (
            <div className="mt-8">
              <p className="mb-2 font-semibold">Check-in history</p>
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
            const p = krProblem(f); if (p) return setErr(p);
            start(async () => {
              await updateKeyResult(kr.id, { title: f.title, ownerId: f.ownerId, metric: f.metric, weight: f.weight, ...krValues(f) });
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
