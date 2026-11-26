"use client";

import { useState, useTransition } from "react";
import { KeyRound, Pencil, UserPlus } from "lucide-react";
import { Modal, ModalHead } from "./ui";
import { addMember, resetPassword, updateMember } from "@/lib/actions";

const CITY_NAMES = ["Hyderabad", "Dubai", "Ras Al Khaimah", "Abu Dhabi", "Madinah", "Bengaluru", "Mumbai"];

const L = ({ label, children }: { label: string; children: React.ReactNode }) => <label className="block"><span className="mb-1 block font-medium">{label}</span>{children}</label>;

export function AddMember() {
  const blank = { name: "", email: "", password: "", title: "", role: "member" as "member" | "admin", faithMode: false, city: "Hyderabad" };
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(blank);
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  return (
    <>
      <button className="btn btn-primary" onClick={() => setOpen(true)}><UserPlus size={15} /> Add member</button>
      <Modal open={open} onClose={() => setOpen(false)} label="Add member">
        <ModalHead title="Add a team member" onClose={() => setOpen(false)} />
        <div className="grid gap-3 px-5 py-4 sm:grid-cols-2">
          <label className="block"><span className="mb-1 block font-medium">Full name</span><input className="field" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
          <label className="block"><span className="mb-1 block font-medium">Title</span><input className="field" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Factory supervisor" /></label>
          <label className="block"><span className="mb-1 block font-medium">Email</span><input type="email" className="field" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
          <label className="block"><span className="mb-1 block font-medium">Temporary password</span><input className="field" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} placeholder="8+ characters" /></label>
          <L label="City"><select className="field" value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })}>{CITY_NAMES.map((c) => <option key={c}>{c}</option>)}</select></L>
          <L label="Access"><select className="field" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as "member" })}><option value="member">Member</option><option value="admin">Admin</option></select></L>
          <label className="flex items-start gap-3 rounded-md border border-line p-3 sm:col-span-2">
            <input type="checkbox" className="mt-1 accent-forest" checked={f.faithMode} onChange={(e) => setF({ ...f, faithMode: e.target.checked })} />
            <span><b className="font-medium">Show salah features</b><span className="block text-ink-2">Salah log, a day planned around prayer times, and Muhasabah. Off means a standard morning-to-night day. You can change this later.</span></span>
          </label>
          {err && <p className="text-sm text-urgent sm:col-span-2">{err}</p>}
        </div>
        <div className="flex justify-end gap-2 border-t border-line-2 px-5 py-3">
          <button className="btn btn-quiet" onClick={() => setOpen(false)}>Cancel</button>
          <button className="btn btn-primary" disabled={pending} onClick={() => {
            if (f.name.trim().length < 2 || !f.email.includes("@") || f.password.length < 8) return setErr("Add a name, a valid email and a password of 8 or more characters.");
            start(async () => { const r = await addMember(f); if (r?.error) setErr(r.error); else { setOpen(false); setF(blank); setErr(""); } });
          }}>{pending ? "Adding…" : "Add member"}</button>
        </div>
      </Modal>
    </>
  );
}

export function MemberToggles({ id, faithMode, role, active, isMe }: { id: string; faithMode: boolean; role: string; active: boolean; isMe: boolean }) {
  const [, start] = useTransition();
  const Toggle = ({ on, label, onChange, disabled }: { on: boolean; label: string; onChange: (v: boolean) => void; disabled?: boolean }) => (
    <label className="flex items-center gap-2 text-[13px] text-ink-2">
      <button role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)}
        className={`relative h-5 w-9 rounded-full transition-colors disabled:opacity-40 ${on ? "bg-forest" : "bg-line"}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-[left] ${on ? "left-[18px]" : "left-0.5"}`} />
      </button>
      {label}
    </label>
  );
  return (
    <div className="flex flex-wrap items-center gap-4">
      <Toggle on={faithMode} label="Salah" onChange={(v) => start(() => updateMember(id, { faithMode: v }))} />
      <Toggle on={role === "admin"} label="Admin" disabled={isMe} onChange={(v) => start(() => updateMember(id, { role: v ? "admin" : "member" }))} />
      <Toggle on={active} label="Active" disabled={isMe} onChange={(v) => start(() => updateMember(id, { active: v }))} />
    </div>
  );
}

export function ResetPassword({ id, name }: { id: string; name: string }) {
  const [open, setOpen] = useState(false);
  const [pw, setPw] = useState("");
  const [msg, setMsg] = useState<{ ok?: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <>
      <button className="btn btn-quiet h-7 px-2 text-[13px]" onClick={() => { setOpen(true); setMsg(null); setPw(""); }}><KeyRound size={14} /> Reset password</button>
      <Modal open={open} onClose={() => setOpen(false)} label="Reset password" width={440}>
        <ModalHead title={`Reset password for ${name.split(" ")[0]}`} onClose={() => setOpen(false)} />
        <div className="space-y-3 px-5 py-4">
          <label className="block"><span className="mb-1 block font-medium">New temporary password</span>
            <input autoFocus className="field" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="8+ characters" /></label>
          <p className="text-ink-2">Share it with them directly. They can change it in Settings after signing in.</p>
          {msg && <p className={msg.ok ? "text-forest" : "text-urgent"} role="status">{msg.text}</p>}
        </div>
        <div className="flex justify-end gap-2 border-t border-line-2 px-5 py-3">
          <button className="btn btn-quiet" onClick={() => setOpen(false)}>{msg?.ok ? "Done" : "Cancel"}</button>
          {!msg?.ok && <button className="btn btn-primary" disabled={pending} onClick={() => start(async () => {
            const r = await resetPassword(id, pw);
            setMsg(r.error ? { text: r.error } : { ok: true, text: "Password reset." });
          })}>{pending ? "Saving…" : "Reset password"}</button>}
        </div>
      </Modal>
    </>
  );
}

export function EditMember({ u }: { u: { id: string; name: string; title: string | null; city: string } }) {
  const [open, setOpen] = useState(false);
  const init = { name: u.name, title: u.title ?? "", city: u.city };
  const [f, setF] = useState(init);
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  return (
    <>
      <button className="btn btn-quiet h-7 px-2 text-[13px]" onClick={() => { setF(init); setErr(""); setOpen(true); }}><Pencil size={14} /> Edit</button>
      <Modal open={open} onClose={() => setOpen(false)} label="Edit member" width={480}>
        <ModalHead title={`Edit ${u.name.split(" ")[0]}`} onClose={() => setOpen(false)} />
        <div className="space-y-3 px-5 py-4">
          <label className="block"><span className="mb-1 block font-medium">Full name</span><input className="field" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
          <label className="block"><span className="mb-1 block font-medium">Title</span><input className="field" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
          <L label="City"><select className="field" value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })}>{CITY_NAMES.map((c) => <option key={c}>{c}</option>)}</select></L>
          {err && <p className="text-sm text-urgent">{err}</p>}
        </div>
        <div className="flex justify-end gap-2 border-t border-line-2 px-5 py-3">
          <button className="btn btn-quiet" onClick={() => setOpen(false)}>Cancel</button>
          <button className="btn btn-primary" disabled={pending} onClick={() => {
            if (f.name.trim().length < 2) return setErr("Enter a full name.");
            start(async () => { await updateMember(u.id, { name: f.name.trim(), title: f.title.trim() || null, city: f.city }); setOpen(false); });
          }}>{pending ? "Saving…" : "Save changes"}</button>
        </div>
      </Modal>
    </>
  );
}
