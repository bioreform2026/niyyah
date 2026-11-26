"use client";
import { useEffect, useRef } from "react";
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
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-ink/25 px-4 pt-[12vh]" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} role="dialog" aria-label={label} className="sheet w-full rounded-lg border border-line bg-surface shadow-[0_24px_60px_-20px_rgba(22,34,28,.35)]" style={{ maxWidth: width }}>
        {children}
      </div>
    </div>
  );
}

export function ModalHead({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <div className="flex items-center justify-between border-b border-line-2 px-5 py-3">
      <h2 className="text-[15px] font-semibold">{title}</h2>
      <button className="btn btn-quiet h-7 px-1.5" onClick={onClose} aria-label="Close"><X size={16} /></button>
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-md border border-dashed border-line px-6 py-10 text-center">
      <p className="font-medium text-ink-2">{title}</p>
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
