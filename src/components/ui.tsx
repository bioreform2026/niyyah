"use client";
import { useEffect, useRef, useState as useStateClient } from "react";
import clsx from "clsx";
import { X } from "lucide-react";
import { PRIORITY } from "@/lib/labels";
export { PRIORITY };

export function Avatar({ user, size = 22 }: { user?: { name: string; color: string } | null; size?: number }) {
  if (!user) return <span className="inline-grid place-items-center rounded-full border border-dashed border-ink-3/60 text-ink-3" style={{ width: size, height: size, fontSize: size * 0.45 }}>?</span>;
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
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#050C1F75] md:items-start md:px-4 md:pt-[10vh]" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={label}
        className="sheet-up max-h-[92dvh] w-full overflow-y-auto rounded-t-xl bg-surface pb-[env(safe-area-inset-bottom)] shadow-[var(--shadow-overlay)] md:max-h-[80vh] md:rounded-lg md:pb-0" style={{ maxWidth: width }}>
        <div className="mx-auto mt-2 h-1 w-9 rounded-full bg-line md:hidden" aria-hidden />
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
        <div key={t.id} role="status" className={clsx("toast-in pointer-events-auto flex max-w-[420px] items-center gap-3 rounded-md px-4 py-2.5 text-[14px] text-white shadow-[var(--shadow-overlay)]", t.tone === "error" ? "bg-[#AE2E24]" : "bg-[#292A2E]")}>
          <span className="min-w-0 flex-1">{t.text}</span>
          {t.href && <a href={t.href} className="font-semibold text-[#8FB8F6] hover:underline" onClick={() => drop(t.id)}>Open</a>}
          {t.action && <button className="font-semibold text-[#8FB8F6] hover:underline" onClick={async () => { drop(t.id); await t.action!.run(); }}>{t.action.label}</button>}
        </div>
      ))}
    </div>
  );
}

export function ModalHead({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <div className="flex items-center justify-between px-6 pb-2 pt-5">
      <h2 className="text-[20px] leading-6">{title}</h2>
      <button className="btn btn-quiet h-7 px-1.5" onClick={onClose} aria-label="Close"><X size={16} /></button>
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-lg bg-paper px-6 py-10 text-center">
      <p className="font-semibold text-ink">{title}</p>
      {children && <div className="mt-1 text-ink-3">{children}</div>}
    </div>
  );
}

export function ProgressBar({ value, expected, tone = "forest" }: { value: number; expected?: number; tone?: "forest" | "dawn" | "urgent" | "high" }) {
  const color = { forest: "bg-forest", dawn: "bg-dawn", urgent: "bg-urgent", high: "bg-high" }[tone];
  return (
    <div className="relative h-1.5 w-full overflow-visible rounded-full bg-line-2">
      <div className={clsx("h-full rounded-full transition-[width] duration-500", color)} style={{ width: `${Math.round(value * 100)}%` }} />
      {expected !== undefined && <div className="absolute -top-1 h-3.5 w-px bg-ink-3/70" style={{ left: `${expected * 100}%` }} title="Where we should be by now" />}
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
        <div role="menu" aria-label={label} className={clsx("sheet absolute top-full z-50 mt-1 min-w-48 rounded-md bg-surface py-1.5 shadow-[var(--shadow-overlay)]", align === "right" ? "right-0" : "left-0")}>
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

export function MenuItem({ onClick, href, children, danger }: { onClick?: () => void; href?: string; children: React.ReactNode; danger?: boolean }) {
  const cls = clsx("flex w-full items-center gap-2.5 px-3 py-1.5 text-left hover:bg-line-2", danger ? "text-urgent" : "text-ink");
  return href ? <a role="menuitem" href={href} className={cls} onClick={onClick}>{children}</a> : <button role="menuitem" className={cls} onClick={onClick}>{children}</button>;
}

/** ADS lozenge for statuses. */
export function Lozenge({ tone = "default", children }: { tone?: "default" | "inprogress" | "success" | "moved" | "removed" | "new"; children: React.ReactNode }) {
  return <span className={`lozenge lz-${tone}`}>{children}</span>;
}

/** Confluence page header: breadcrumbs, title, actions. */
export function PageHeader({ crumbs, title, sub, actions }: { crumbs?: { label: string; href?: string }[]; title: React.ReactNode; sub?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <header className="mb-6">
      {crumbs && crumbs.length > 0 && (
        <nav aria-label="Breadcrumb" className="mb-2 flex flex-wrap items-center gap-1 text-[13px] text-ink-3">
          {crumbs.map((c, i) => (
            <span key={i} className="flex items-center gap-1">
              {c.href ? <a href={c.href} className="hover:text-ink hover:underline">{c.label}</a> : <span>{c.label}</span>}
              {i < crumbs.length - 1 && <span aria-hidden className="px-0.5">/</span>}
            </span>
          ))}
        </nav>
      )}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[24px] leading-7">{title}</h1>
          {sub && <div className="mt-1 text-ink-2">{sub}</div>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}

/**
 * A ring that fills with progress. Colour moves from blue (started) to green (done);
 * the fill animates whenever the value changes, so ticking something off is visible.
 */
export function ProgressRing({ value, size = 40, stroke = 4, label, showPct = true, tone, className }: { value: number; size?: number; stroke?: number; label?: string; showPct?: boolean; tone?: string; className?: string }) {
  const v = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const color = tone ?? (v >= 1 ? "#22A06B" : v >= 0.66 ? "#1868DB" : v > 0 ? "#357DE8" : "#B7B9BE");
  return (
    <span className={clsx("relative inline-grid flex-none place-items-center", className)} style={{ width: size, height: size }} role="img" aria-label={label ?? `${Math.round(v * 100)}% done`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#0515240F" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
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
