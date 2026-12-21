"use client";
import { useState, useTransition } from "react";
import { signOutEverywhere, updateProfile } from "@/lib/actions";

const CITY_NAMES = ["Hyderabad", "Dubai", "Ras Al Khaimah", "Abu Dhabi", "Madinah", "Bengaluru", "Mumbai"];

export function SettingsForm({ name, city, madhab, faith }: { name: string; city: string; madhab: string; faith: boolean }) {
  const [f, setF] = useState({ name, city, madhab: madhab as "hanafi" | "shafi", password: "" });
  const [msg, setMsg] = useState<{ ok?: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="space-y-4 rounded-lg border border-line bg-surface p-5">
      <label className="block"><span className="mb-1 block font-medium">Name</span><input className="field" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
      <label className="block">
        <span className="mb-1 block font-medium">City</span>
        <select className="field" value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })}>{CITY_NAMES.map((c) => <option key={c}>{c}</option>)}</select>
        <span className="mt-1 block text-[13px] text-ink-3">{faith ? "Sets your prayer times and timezone." : "Sets your timezone."}</span>
      </label>
      {faith && (
        <label className="block">
          <span className="mb-1 block font-medium">Asr time</span>
          <select className="field" value={f.madhab} onChange={(e) => setF({ ...f, madhab: e.target.value as "hanafi" })}>
            <option value="hanafi">Hanafi (later Asr)</option><option value="shafi">Shafi'i, Maliki, Hanbali (earlier Asr)</option>
          </select>
        </label>
      )}
      <label className="block"><span className="mb-1 block font-medium">New password</span><input type="password" autoComplete="new-password" className="field" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} placeholder="Leave blank to keep the current one (10+ characters)" /></label>
      {msg && <p className={msg.ok ? "text-forest" : "text-urgent"} role="status">{msg.text}</p>}
      <button className="btn btn-primary" disabled={pending} onClick={() => start(async () => {
        const r = await updateProfile(f);
        setMsg(r?.error ? { text: r.error } : { ok: true, text: "Settings saved." });
        if (!r?.error) setF((s) => ({ ...s, password: "" }));
      })}>{pending ? "Saving…" : "Save settings"}</button>
    </div>
  );
}

export function SignOutEverywhere() {
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <p className="flex-1 text-ink-2">Lost a phone or used a shared computer? This signs you out everywhere except this browser.</p>
      <button className="btn btn-line" disabled={pending || done} onClick={() => start(async () => { await signOutEverywhere(); setDone(true); })}>{done ? "Signed out of other devices" : pending ? "Signing out…" : "Sign out of other devices"}</button>
    </div>
  );
}
