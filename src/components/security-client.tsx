"use client";

import { useState, useTransition } from "react";
import { ShieldCheck, Smartphone, Monitor, Copy } from "lucide-react";
import { mfaBegin, mfaConfirm, mfaDisable, mfaNewRecoveryCodes, revokeSession, setReminderTimes, setRequireMfa, adminResetMfa } from "@/lib/actions";
import { toast } from "./ui";

export function TwoStep({ enabled, since, codesLeft, required }: { enabled: boolean; since?: string | null; codesLeft: number; required: boolean }) {
  const [step, setStep] = useState<"idle" | "scan" | "codes">("idle");
  const [qr, setQr] = useState<{ qr: string; secret: string } | null>(null);
  const [codes, setCodes] = useState<string[]>([]);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const begin = () => start(async () => {
    setError(null);
    const r = await mfaBegin();
    if ("error" in r) setError(r.error ?? null); else { setQr(r); setStep("scan"); }
  });
  const confirm = () => start(async () => {
    setError(null);
    const r = await mfaConfirm(code);
    if ("error" in r) setError(r.error ?? null); else { setCodes(r.codes); setStep("codes"); setCode(""); }
  });
  const regen = () => {
    const c = prompt("Enter the current 6-digit code from your authenticator app to make new recovery codes.");
    if (!c) return;
    start(async () => {
      const r = await mfaNewRecoveryCodes(c);
      if ("error" in r) toast({ text: r.error ?? "That didn't work", tone: "error" }); else { setCodes(r.codes); setStep("codes"); }
    });
  };
  const disable = () => {
    const p = prompt("Enter your password to turn off two-step sign-in.");
    if (!p) return;
    start(async () => {
      const r = await mfaDisable(p);
      if (r.error) toast({ text: r.error, tone: "error" }); else toast({ text: "Two-step sign-in is off" });
    });
  };

  if (step === "codes") return (
    <div>
      <p className="mb-2 font-semibold text-ink">Save these recovery codes</p>
      <p className="mb-3 text-ink-2">Each one works once, if you lose your phone. Put them in your password manager now: they won't be shown again.</p>
      <ul className="grid grid-cols-2 gap-1.5 rounded-md bg-paper p-3 font-mono text-[14px]">{codes.map((c) => <li key={c}>{c}</li>)}</ul>
      <div className="mt-3 flex gap-2">
        <button className="btn btn-line" onClick={() => { navigator.clipboard.writeText(codes.join("\n")); toast({ text: "Copied" }); }}><Copy size={14} /> Copy</button>
        <button className="btn btn-primary" onClick={() => { setStep("idle"); location.reload(); }}>I've saved them</button>
      </div>
    </div>
  );

  if (step === "scan" && qr) return (
    <div>
      <p className="mb-3 text-ink-2">Open your authenticator app (Google Authenticator, Microsoft Authenticator or 1Password), add an account, and scan this code.</p>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <div className="w-[184px] flex-none rounded-md border border-line bg-white p-1" dangerouslySetInnerHTML={{ __html: qr.qr }} aria-label="QR code for your authenticator app" role="img" />
        <div className="min-w-0 flex-1">
          <p className="text-[13px] text-ink-3">Can't scan? Type this key instead:</p>
          <p className="mb-4 break-all font-mono text-[14px] text-ink">{qr.secret}</p>
          <label className="block">
            <span className="mb-1 block font-medium">6-digit code from the app</span>
            <input className="field w-40 font-mono text-[18px] tracking-[0.2em]" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} onKeyDown={(e) => e.key === "Enter" && code.length === 6 && confirm()} autoFocus />
          </label>
          {error && <p className="mt-2 text-sm text-urgent" role="alert">{error}</p>}
          <div className="mt-3 flex gap-2">
            <button className="btn btn-primary" onClick={confirm} disabled={pending || code.length !== 6}>{pending ? "Checking…" : "Turn on"}</button>
            <button className="btn btn-quiet" onClick={() => setStep("idle")}>Cancel</button>
          </div>
        </div>
      </div>
    </div>
  );

  return enabled ? (
    <div className="flex flex-wrap items-center gap-3">
      <ShieldCheck size={20} className="text-success" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-ink">Two-step sign-in is on</p>
        <p className="text-[13px] text-ink-3">Since {since}. {codesLeft} recovery {codesLeft === 1 ? "code" : "codes"} left.</p>
      </div>
      <button className="btn btn-line" onClick={regen} disabled={pending}>New recovery codes</button>
      {!required && <button className="btn btn-quiet text-urgent" onClick={disable} disabled={pending}>Turn off</button>}
    </div>
  ) : (
    <div>
      <p className="mb-3 text-ink-2">After your password, Niyyah will ask for a 6-digit code from an app on your phone. A stolen password alone won't get anyone in.</p>
      {error && <p className="mb-2 text-sm text-urgent" role="alert">{error}</p>}
      <button className="btn btn-primary" onClick={begin} disabled={pending}>{pending ? "One moment…" : "Turn on two-step sign-in"}</button>
    </div>
  );
}

export type DeviceRow = { id: string; kind: string; label: string; where: string; lastSeen: string; current: boolean };

export function Devices({ rows }: { rows: DeviceRow[] }) {
  const [pending, start] = useTransition();
  return (
    <ul className="divide-y divide-line rounded-md border border-line">
      {rows.map((d) => (
        <li key={d.id} className="flex items-center gap-3 px-3 py-2.5">
          {d.kind === "device" || /android|iphone|mobile/i.test(d.label) ? <Smartphone size={18} className="flex-none text-ink-3" /> : <Monitor size={18} className="flex-none text-ink-3" />}
          <div className="min-w-0 flex-1">
            <p className="truncate text-ink">{d.label}{d.current && <span className="lozenge lz-success ml-2">This device</span>}</p>
            <p className="text-[12px] text-ink-3">{d.kind === "device" ? "Phone app reminders · " : ""}{d.where} · active {d.lastSeen}</p>
          </div>
          {!d.current && <button className="btn btn-quiet h-7 px-2 text-[13px]" disabled={pending} onClick={() => start(async () => { await revokeSession(d.id); toast({ text: "Signed out that device" }); })}>Sign out</button>}
        </li>
      ))}
    </ul>
  );
}

export function ReminderTimes({ morning, evening, faith }: { morning: string; evening: string; faith: boolean }) {
  const [, start] = useTransition();
  const save = (patch: { morningAt?: string; eveningAt?: string }) => start(async () => { await setReminderTimes(patch); toast({ text: "Reminder times saved" }); });
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="block">
        <span className="mb-1 block font-medium">Morning plan</span>
        <input type="time" className="field h-9 py-0" defaultValue={morning} onBlur={(e) => e.target.value !== morning && save({ morningAt: e.target.value })} />
        <span className="mt-1 block text-[12px] text-ink-3">What's due today, first thing</span>
      </label>
      <label className="block">
        <span className="mb-1 block font-medium">{faith ? "Muhasabah" : "Close the day"}</span>
        <input type="time" className="field h-9 py-0" defaultValue={evening} onBlur={(e) => e.target.value !== evening && save({ eveningAt: e.target.value })} />
        <span className="mt-1 block text-[12px] text-ink-3">Tick off what's done, move the rest</span>
      </label>
    </div>
  );
}

export function RequireMfa({ on }: { on: boolean }) {
  const [pending, start] = useTransition();
  return (
    <label className="flex items-start gap-3">
      <input type="checkbox" className="mt-1 accent-forest" defaultChecked={on} disabled={pending}
        onChange={(e) => { const v = e.target.checked; start(async () => { const r = await setRequireMfa(v); if (r.error) { toast({ text: r.error, tone: "error" }); e.target.checked = !v; } else toast({ text: v ? "Everyone will be asked to set up two-step sign-in" : "Two-step sign-in is now optional" }); }); }} />
      <span>
        <span className="block font-medium text-ink">Require two-step sign-in for everyone</span>
        <span className="block text-[13px] text-ink-3">People without it are taken to set it up the next time they open Niyyah.</span>
      </span>
    </label>
  );
}

export function ResetMfa({ id, name }: { id: string; name: string }) {
  const [pending, start] = useTransition();
  return (
    <button className="btn btn-quiet h-7 px-2 text-[13px]" disabled={pending}
      onClick={() => confirm(`Reset two-step sign-in for ${name}? Use this if they lost their phone. They'll be signed out everywhere and set it up again.`) && start(async () => { await adminResetMfa(id); toast({ text: `Reset for ${name}` }); })}>
      Reset two-step
    </button>
  );
}
