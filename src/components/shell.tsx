"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import clsx from "clsx";
import { Command } from "cmdk";
import {
  Sun, ListChecks, CalendarCheck, MessagesSquare, Target, Users, Inbox, Settings, Plus, Search, LogOut, CircleDot, MessageSquareMore, LifeBuoy,
} from "lucide-react";
import { Avatar, Modal, compose } from "./ui";
import { Composer } from "./composer";
import { logout } from "@/lib/actions";
import type { Member, KrOption } from "@/lib/queries";

type Me = { id: string; name: string; color: string; role: string; faithMode: boolean; today: string };
type NextPrayer = { name: string; at: string }[];

const NAV = [
  { href: "/", label: "Today", icon: Sun, key: "d" },
  { href: "/tasks", label: "Tasks", icon: ListChecks, key: "t" },
  { href: "/requests", label: "Requests", icon: MessagesSquare, key: "r" },
  { href: "/okrs", label: "OKRs", icon: Target, key: "o" },
  { href: "/review", label: "Weekly review", icon: CalendarCheck, key: "w" },
  { href: "/team", label: "Team", icon: Users, key: "m" },
  { href: "/inbox", label: "Inbox", icon: Inbox, key: "i" },
];

function useNextPrayer(list: NextPrayer) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => { setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t); }, []);
  if (!now || !list.length) return null;
  const next = list.find((p) => new Date(p.at).getTime() > now);
  if (!next) return null;
  const mins = Math.round((new Date(next.at).getTime() - now) / 60000);
  return { name: next.name, mins, at: new Date(next.at) };
}

function inText(mins: number) {
  if (mins < 60) return `in ${mins} min`;
  const h = Math.floor(mins / 60), m = mins % 60;
  return m ? `in ${h}h ${m}m` : `in ${h}h`;
}

export function AppShell({ me, team, krs, counts, prayers, tz, children }: {
  me: Me; team: Member[]; krs: KrOption[]; counts: { inbox: number; requests: number }; prayers: NextPrayer; tz: string; children: React.ReactNode;
}) {
  const path = usePathname();
  const router = useRouter();
  const [palette, setPalette] = useState(false);
  const next = useNextPrayer(prayers);

  useEffect(() => {
    let g = false;
    let gTimer: ReturnType<typeof setTimeout>;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      const typing = el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName);
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (document.querySelector("[role=dialog]:not([aria-label='Command menu'])")) return;
        setPalette((p) => !p); return;
      }
      if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
      if (document.querySelector("[role=dialog]")) return;
      if (g) {
        const hit = NAV.find((n) => n.key === e.key.toLowerCase());
        g = false;
        if (hit) { e.preventDefault(); router.push(hit.href); }
        return;
      }
      if (e.key === "g") { g = true; clearTimeout(gTimer); gTimer = setTimeout(() => (g = false), 900); return; }
      if (e.key === "c") { e.preventDefault(); compose({ kind: "task" }); }
      if (e.key === "u") { e.preventDefault(); compose({ kind: "request", defaults: { reqType: "update" } }); }
      if (e.key === "/") { e.preventDefault(); setPalette(true); }
    };
    window.addEventListener("keydown", onKey);
    // Live updates: check a small fingerprint every few seconds and refresh only when something changed.
    let last: string | null = null;
    let busy = false;
    const check = async () => {
      if (busy || document.visibilityState !== "visible" || document.querySelector("[role=dialog]")) return;
      busy = true;
      try {
        const r = await fetch("/api/pulse", { cache: "no-store" });
        const { v } = await r.json();
        if (last !== null && v !== last) router.refresh();
        last = v;
      } catch {} finally { busy = false; }
    };
    check();
    const poll = setInterval(check, 8_000);
    const onVisible = () => document.visibilityState === "visible" && check();
    document.addEventListener("visibilitychange", onVisible);
    return () => { window.removeEventListener("keydown", onKey); document.removeEventListener("visibilitychange", onVisible); clearInterval(poll); };
  }, [router]);

  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  const badge = (href: string) => (href === "/inbox" ? counts.inbox : href === "/requests" ? counts.requests : 0);

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[232px_1fr]">
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-line bg-paper px-3 py-4 md:flex">
        <Link href="/" className="mb-5 flex items-center gap-2 px-2">
          <svg width="26" height="26" viewBox="0 0 64 64" aria-hidden><rect width="64" height="64" rx="14" fill="#1C4A32" /><path d="M12 42a20 20 0 0 1 40 0" fill="none" stroke="#F6ECD8" strokeWidth="4" strokeLinecap="round" /><circle cx="40" cy="26" r="5" fill="#C08A2E" /></svg>
          <span className="font-display text-[19px] font-semibold tracking-tight">Niyyah</span>
        </Link>

        <button onClick={() => setPalette(true)} className="mb-2 flex h-8 items-center gap-2 rounded-md border border-line bg-surface px-2.5 text-ink-3 hover:border-[#C6D0C9]">
          <Search size={14} /> <span className="flex-1 text-left">Search or jump</span> <kbd>⌘K</kbd>
        </button>
        <button onClick={() => compose({ kind: "task" })} className="btn btn-primary mb-4 w-full justify-center">
          <Plus size={15} /> New task <kbd className="ml-auto border-white/30 bg-white/10 text-white/80">C</kbd>
        </button>

        <nav className="space-y-0.5" aria-label="Main">
          {NAV.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} aria-current={active(href) ? "page" : undefined}
              className={clsx("flex h-8 items-center gap-2.5 rounded-md px-2.5 transition-colors", active(href) ? "bg-surface font-medium text-ink shadow-[0_0_0_1px_var(--color-line)]" : "text-ink-2 hover:bg-line-2")}>
              <Icon size={16} className={active(href) ? "text-forest" : "text-ink-3"} />
              <span className="flex-1">{label}</span>
              {badge(href) > 0 && <span className="min-w-5 rounded-full bg-forest px-1.5 text-center text-[11px] font-semibold leading-5 text-white">{badge(href)}</span>}
            </Link>
          ))}
        </nav>

        <div className="mt-auto space-y-3">
          {me.faithMode && next && (
            <div className={clsx("rounded-md border px-3 py-2.5", next.mins <= 15 ? "border-dawn/40 bg-dawn-soft" : "border-line bg-surface")}>
              <p className="text-xs text-ink-3">Next salah</p>
              <p className="font-medium">{next.name} <span className="font-normal text-ink-2">{inText(next.mins)}</span></p>
              {next.mins <= 15 && <p className="mt-0.5 text-xs text-ink-2">Time to wrap up what you're on.</p>}
            </div>
          )}
          <div className="flex items-center gap-2 px-1">
            <Avatar user={me} size={26} />
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate font-medium">{me.name}</p>
              <p className="text-xs text-ink-3">{me.role === "admin" ? "Admin" : "Member"}</p>
            </div>
            <Link href="/settings" className="btn btn-quiet h-7 px-1.5" aria-label="Settings"><Settings size={15} /></Link>
            <form action={logout}><button className="btn btn-quiet h-7 px-1.5" aria-label="Sign out"><LogOut size={15} /></button></form>
          </div>
        </div>
      </aside>

      <main className="min-w-0 overflow-x-clip pb-24 md:pb-0">{children}</main>

      {/* Mobile bar */}
      <nav className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-around border-t border-line bg-surface/95 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden" aria-label="Main">
        {NAV.slice(0, 2).map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} className={clsx("flex flex-col items-center gap-0.5 px-3 py-2 text-[11px]", active(href) ? "text-forest" : "text-ink-3")}><Icon size={20} />{label}</Link>
        ))}
        <button onClick={() => compose({ kind: "task" })} className="-mt-6 grid h-12 w-12 place-items-center rounded-full bg-forest text-white shadow-lg" aria-label="New task"><Plus size={22} /></button>
        {[NAV[2], NAV[6]].map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} className={clsx("relative flex flex-col items-center gap-0.5 px-3 py-2 text-[11px]", active(href) ? "text-forest" : "text-ink-3")}>
            <Icon size={20} />{label}
            {badge(href) > 0 && <span className="absolute right-2 top-1 h-2 w-2 rounded-full bg-urgent" />}
          </Link>
        ))}
      </nav>

      <Composer me={me} team={team} krs={krs} />
      <Palette open={palette} onClose={() => setPalette(false)} />
    </div>
  );
}

type Hit = { kind: "task" | "request"; ref: string; title: string; href: string; status: string };

function Palette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);

  useEffect(() => { if (!open) setQ(""); }, [open]);
  useEffect(() => {
    if (q.trim().length < 2) { setHits([]); return; }
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: ctrl.signal }).then((r) => r.json()).then(setHits).catch(() => {});
    }, 120);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [q]);

  const go = (href: string) => { onClose(); router.push(href); };
  const make = (kind: "task" | "request", reqType?: string) => { onClose(); setTimeout(() => compose({ kind, defaults: reqType ? { reqType } : undefined }), 20); };
  const item = "flex h-9 cursor-pointer items-center gap-2.5 rounded-md px-2.5 text-ink-2";

  return (
    <Modal open={open} onClose={onClose} label="Command menu" width={600}>
      <Command label="Command menu" className="overflow-hidden rounded-lg">
        <div className="flex items-center gap-2 border-b border-line-2 px-4">
          <Search size={16} className="text-ink-3" />
          <Command.Input autoFocus value={q} onValueChange={setQ} placeholder="Search tasks and requests, or type a command" className="h-12 flex-1 bg-transparent text-[15px] outline-none focus-visible:outline-none placeholder:text-ink-3" />
          <kbd>esc</kbd>
        </div>
        <Command.List className="max-h-[380px] overflow-y-auto p-2">
          <Command.Empty className="px-3 py-6 text-center text-ink-3">Nothing matches “{q}”.</Command.Empty>
          {hits.length > 0 && (
            <Command.Group heading="Results" className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:text-ink-3">
              {hits.map((h) => (
                <Command.Item key={h.href} value={`${h.ref} ${h.title}`} onSelect={() => go(h.href)} className={item}>
                  {h.kind === "task" ? <CircleDot size={15} /> : <MessagesSquare size={15} />}
                  <span className="w-14 text-xs text-ink-3">{h.ref}</span>
                  <span className="flex-1 truncate text-ink">{h.title}</span>
                  <span className="text-xs text-ink-3">{h.status}</span>
                </Command.Item>
              ))}
            </Command.Group>
          )}
          <Command.Group heading="Create" className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:text-ink-3">
            <Command.Item onSelect={() => make("task")} className={item}><CircleDot size={15} /> New task <kbd className="ml-auto">C</kbd></Command.Item>
            <Command.Item onSelect={() => make("request", "update")} className={item}><MessageSquareMore size={15} /> Ask someone for an update <kbd className="ml-auto">U</kbd></Command.Item>
            <Command.Item onSelect={() => make("request", "ticket")} className={item}><LifeBuoy size={15} /> Raise a ticket</Command.Item>
            <Command.Item onSelect={() => go("/okrs?new=1")} className={item}><Target size={15} /> New objective</Command.Item>
          </Command.Group>
          <Command.Group heading="Go to" className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:text-ink-3">
            {NAV.map(({ href, label, icon: Icon, key }) => (
              <Command.Item key={href} onSelect={() => go(href)} className={item}><Icon size={15} /> {label} <span className="ml-auto flex gap-1"><kbd>G</kbd><kbd>{key.toUpperCase()}</kbd></span></Command.Item>
            ))}
            <Command.Item onSelect={() => go("/settings")} className={item}><Settings size={15} /> Settings</Command.Item>
          </Command.Group>
        </Command.List>
      </Command>
    </Modal>
  );
}
