"use client";
import { useEffect, useRef, useState as useStateClient } from "react";
import clsx from "clsx";
import { X } from "lucide-react";
import { PRIORITY } from "@/lib/labels";
import { Illustration, type Scene } from "./illustrations";
export { PRIORITY };

export function Avatar({ user, size = 22 }: { user?: { name: string; color: string } | null; size?: number }) {
  if (!user) return <span className="inline-grid place-items-center rounded-full bg-surface-2 text-ink-3" style={{ width: size, height: size, fontSize: size * 0.45 }}>?</span>;
  const initials = user.name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join("").toUpperCase();
  return (
    <span title={user.name} className="inline-grid flex-none place-items-center rounded-full font-semibold text-white" style={{ width: size, height: size, background: user.color, fontSize: size * 0.4 }}>
      {initials}
    </span>
  );
}


export function PriorityIcon({ p, className }: { p: string; className?: string }) {
  const bars = p === "urgent" ? 4 : p === "high" ? 3 : p === "normal" ? 2 : 1;
  if (p === "urgent") return (
    <svg width="14" height="14" viewBox="0 0 14 14" className={clsx("text-urgent", className)} aria-label="Urgent"><rect width="14" height="14" rx="3" fill="currentColor"/><path d="M7 3.5v4.2M7 9.8v.4" stroke="#fff" strokeWidth="1.8" strokeLinecap="round"/></svg>
  );
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" className={clsx(PRIORITY[p]?.cls, className)} aria-label={PRIORITY[p]?.label}>
      {[0, 1, 2].map((i) => <rect key={i} x={1 + i * 4.5} y={10 - i * 3.5} width="3" height={3 + i * 3.5} rx="1" fill="currentColor" opacity={i < bars ? 1 : 0.22} />)}
    </svg>
  );
}

export function Modal({ open, onClose, children, width = 560, label }: { open: boolean; onClose: () => void; children: React.ReactNode; width?: number; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [open, onClose]);
  if (!open) return null;
  // phones: a sheet from the bottom, within thumb reach and above the keyboard; desktop: a centred dialog
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-scrim md:items-start md:px-4 md:pt-[10vh]" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={label}
        className="sheet-up max-h-[92dvh] w-full overflow-y-auto rounded-t-[20px] bg-surface text-ink pb-[env(safe-area-inset-bottom)] shadow-[var(--shadow-overlay)] md:max-h-[80vh] md:rounded-[16px] md:pb-0" style={{ maxWidth: width }}>
        <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-surface-3 md:hidden" aria-hidden />
        {children}
      </div>
    </div>
  );
}

/* ---------------- toasts: short confirmations with an undo ---------------- */

export type ToastInput = { text: string; action?: { label: string; run: () => void | Promise<unknown> }; href?: string; tone?: "ok" | "error" };

export function toast(t: ToastInput) {
  window.dispatchEvent(new CustomEvent("niyyah:toast", { detail: t }));
}

export function Toaster() {
  const [items, setItems] = useStateClient<(ToastInput & { id: number })[]>([]);
  useEffect(() => {
    let n = 0;
    const on = (e: Event) => {
      const id = ++n;
      setItems((xs) => [...xs.slice(-2), { ...(e as CustomEvent<ToastInput>).detail, id }]);
      setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), 6000);
    };
    window.addEventListener("niyyah:toast", on);
    return () => window.removeEventListener("niyyah:toast", on);
  }, [setItems]);
  const drop = (id: number) => setItems((xs) => xs.filter((x) => x.id !== id));
  return (
    <div className="pointer-events-none fixed inset-x-3 bottom-[calc(76px+env(safe-area-inset-bottom))] z-[60] flex flex-col items-center gap-2 md:inset-x-auto md:bottom-6 md:left-6 md:items-start" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} role="status" className={clsx("toast-in pointer-events-auto flex max-w-[420px] items-center gap-3 rounded-[12px] px-4 py-3 text-[15px] text-white shadow-[var(--shadow-overlay)]", t.tone === "error" ? "bg-urgent" : "bg-[#1F1F1F]")}>
          <span className="min-w-0 flex-1">{t.text}</span>
          {t.href && <a href={t.href} className="font-semibold text-white underline-offset-2 hover:underline" onClick={() => drop(t.id)}>Open</a>}
          {t.action && <button className="font-semibold text-white underline-offset-2 hover:underline" onClick={async () => { drop(t.id); await t.action!.run(); }}>{t.action.label}</button>}
        </div>
      ))}
    </div>
  );
}

export function ModalHead({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3 px-6 pb-2 pt-5">
      <h2 className="text-[22px] font-semibold leading-7 tracking-[-0.025em]">{title}</h2>
      <button className="btn btn-line h-9 w-9 rounded-full px-0" onClick={onClose} aria-label="Close"><X size={18} /></button>
    </div>
  );
}

export function Empty({ title, children, scene }: { title: string; children?: React.ReactNode; scene?: Scene }) {
  if (scene) return (
    <div className="flex flex-col items-center rounded-[16px] bg-surface-2 px-6 py-12 text-center">
      <Illustration scene={scene} size={120} className="rise" />
      <p className="mt-4 text-[19px] font-semibold tracking-[-0.02em] text-ink">{title}</p>
      {children && <div className="mt-1 max-w-md text-ink-2">{children}</div>}
    </div>
  );
  return (
    <div className="rounded-[16px] bg-surface-2 px-6 py-10 text-center">
      <p className="font-semibold text-ink">{title}</p>
      {children && <div className="mt-1 text-ink-3">{children}</div>}
    </div>
  );
}

export function ProgressBar({ value, expected, tone = "forest" }: { value: number; expected?: number; tone?: "forest" | "dawn" | "urgent" | "high" }) {
  const color = { forest: "bg-forest", dawn: "bg-dawn", urgent: "bg-urgent", high: "bg-high" }[tone];
  return (
    <div className="relative h-1 w-full overflow-visible rounded-full bg-line">
      <div className={clsx("h-full rounded-full transition-[width] duration-500", color)} style={{ width: `${Math.round(value * 100)}%` }} />
      {expected !== undefined && <div className="absolute -top-1.5 h-4 w-0.5 rounded-full bg-ink" style={{ left: `${expected * 100}%` }} title="Where we should be by now" />}
    </div>
  );
}

export function compose(detail: { kind: "task" | "request"; defaults?: Record<string, unknown> }) {
  window.dispatchEvent(new CustomEvent("niyyah:compose", { detail }));
}

export function ComposeButton({ kind = "task", defaults, className, children, label }: { kind?: "task" | "request"; defaults?: Record<string, unknown>; className?: string; children: React.ReactNode; label?: string }) {
  return <button aria-label={label} className={className ?? "btn btn-quiet h-7 px-2 text-[13px]"} onClick={() => compose({ kind, defaults })}>{children}</button>;
}

/** ADS dropdown menu: a trigger and a list of items. */
export function Menu({ trigger, children, align = "right", label }: { trigger: (p: { open: boolean; toggle: () => void }) => React.ReactNode; children: (close: () => void) => React.ReactNode; align?: "left" | "right"; label: string }) {
  const [open, setOpen] = useStateClient(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", off);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", off); document.removeEventListener("keydown", esc); };
  }, [open, setOpen]);
  return (
    <div ref={ref} className="relative">
      {trigger({ open, toggle: () => setOpen(!open) })}
      {open && (
        <div role="menu" aria-label={label} className={clsx("sheet absolute top-full z-50 mt-1.5 min-w-56 rounded-[14px] bg-surface p-1.5 shadow-[var(--shadow-overlay)]", align === "right" ? "right-0" : "left-0")}>
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

export function MenuItem({ onClick, href, children, danger }: { onClick?: () => void; href?: string; children: React.ReactNode; danger?: boolean }) {
  const cls = clsx("flex min-h-10 w-full items-center gap-3 rounded-[8px] px-3 text-left hover:bg-surface-2", danger ? "text-urgent" : "text-ink");
  return href ? <a role="menuitem" href={href} className={cls} onClick={onClick}>{children}</a> : <button role="menuitem" className={cls} onClick={onClick}>{children}</button>;
}

/** ADS lozenge for statuses. */
export function Lozenge({ tone = "default", children }: { tone?: "default" | "inprogress" | "success" | "moved" | "removed" | "new"; children: React.ReactNode }) {
  return <span className={`lozenge lz-${tone}`}>{children}</span>;
}


/**
 * A ring that fills with progress. Colour moves from blue (started) to green (done);
 * the fill animates whenever the value changes, so ticking something off is visible.
 */
export function ProgressRing({ value, size = 40, stroke = 4, label, showPct = true, tone, className }: { value: number; size?: number; stroke?: number; label?: string; showPct?: boolean; tone?: string; className?: string }) {
  const v = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const color = tone ?? (v >= 1 ? "var(--color-success-bold)" : v > 0 ? "var(--color-forest)" : "var(--color-line)");
  return (
    <span className={clsx("relative inline-grid flex-none place-items-center", className)} style={{ width: size, height: size }} role="img" aria-label={label ?? `${Math.round(v * 100)}% done`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" style={{ stroke: "var(--color-line)" }} strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" style={{ stroke: color }} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - v)} className="ring-fill" />
      </svg>
      {showPct && size >= 32 && (
        <span className="absolute text-center font-semibold tabular-nums leading-none text-ink" style={{ fontSize: Math.max(10, size * 0.26) }}>
          {v >= 1 ? "✓" : `${Math.round(v * 100)}`}{v < 1 && <span className="text-[0.7em] font-medium text-ink-3">%</span>}
        </span>
      )}
    </span>
  );
}

/** Niyyah's own mark for the assistant: the sun from the logo, rising over the arc. Not a sparkle. */
export function AskMark({ size = 16, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden className={className}>
      <path d="M4 17a8 8 0 0 1 16 0" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="15.5" cy="9.5" r="3" fill="#E8A33D" />
    </svg>
  );
}

/** Whether this person has salah features on, for small words like Bismillah and Alhamdulillah. */
export const isFaith = () => typeof document !== "undefined" && document.documentElement.dataset.faith === "1";
