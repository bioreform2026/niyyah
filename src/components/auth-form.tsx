"use client";
import { useActionState } from "react";

export function AuthForm({ action, fields, submit, extra }: {
  action: (s: unknown, f: FormData) => Promise<{ error?: string } | undefined>;
  fields: { name: string; label: string; type?: string; autoComplete?: string }[];
  submit: string; extra?: React.ReactNode;
}) {
  const [state, run, pending] = useActionState(action, undefined);
  return (
    <form action={run} className="space-y-3">
      {fields.map((f) => (
        <label key={f.name} className="block">
          <span className="mb-1 block font-medium">{f.label}</span>
          <input name={f.name} type={f.type ?? "text"} required autoComplete={f.autoComplete} className="field h-10" />
        </label>
      ))}
      {extra}
      {state?.error && <p role="alert" className="text-sm text-urgent">{state.error}</p>}
      <button className="btn btn-primary h-10 w-full justify-center" disabled={pending}>{pending ? "One moment…" : submit}</button>
    </form>
  );
}
