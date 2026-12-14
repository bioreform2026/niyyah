"use client";

import { useActionState, useEffect, useRef } from "react";
import { login, loginMfa } from "@/lib/actions";

type State = { error?: string; mfa?: true; restart?: boolean } | undefined;

export function LoginForm() {
  const [pw, runPw, pendingPw] = useActionState(login as (s: State, f: FormData) => Promise<State>, undefined);
  const [code, runCode, pendingCode] = useActionState(loginMfa as (s: State, f: FormData) => Promise<State>, undefined);
  const askCode = (pw?.mfa || code?.mfa) && !code?.restart;
  const codeRef = useRef<HTMLInputElement>(null);
  useEffect(() => { if (askCode) codeRef.current?.focus(); }, [askCode, code]);

  if (askCode) return (
    <form action={runCode} className="space-y-3">
      <label className="block">
        <span className="mb-1 block font-medium">Code from your authenticator app</span>
        <input ref={codeRef} name="code" required inputMode="numeric" autoComplete="one-time-code" maxLength={12}
          className="field font-mono text-[18px] tracking-[0.2em]" placeholder="123456" />
        <span className="mt-1 block text-[12px] text-ink-3">Lost your phone? Type one of your recovery codes instead.</span>
      </label>
      {code?.error && <p role="alert" className="text-sm text-urgent">{code.error}</p>}
      <button className="btn btn-primary h-10 w-full" disabled={pendingCode}>{pendingCode ? "Checking…" : "Sign in"}</button>
    </form>
  );

  return (
    <form action={runPw} className="space-y-3">
      <label className="block">
        <span className="mb-1 block font-medium">Email</span>
        <input name="email" type="email" required autoComplete="email" className="field" />
      </label>
      <label className="block">
        <span className="mb-1 block font-medium">Password</span>
        <input name="password" type="password" required autoComplete="current-password" className="field" />
      </label>
      {(pw?.error || code?.error) && <p role="alert" className="text-sm text-urgent">{pw?.error ?? code?.error}</p>}
      <button className="btn btn-primary h-10 w-full" disabled={pendingPw}>{pendingPw ? "One moment…" : "Sign in"}</button>
    </form>
  );
}
