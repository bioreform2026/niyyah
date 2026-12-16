"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import clsx from "clsx";
import { Command } from "cmdk";
import {
  Sun, ListChecks, CalendarCheck, CalendarDays, MessagesSquare, Target, Users, Inbox, Settings, Plus, Search, LogOut,
  CircleDot, MessageSquareMore, LifeBuoy, FileText, FolderKanban, Bell, ChevronDown, Menu as MenuIcon, X, CircleHelp,
} from "lucide-react";
import { AskMark, Avatar, Menu, MenuItem, Modal, Toaster, compose } from "./ui";
import { Composer } from "./composer";
import { NativeBridge } from "./native-bridge";
import { Assistant, askNiyyah } from "./assistant";
import { QuickButton } from "./quick-button";
import { WelcomeTour } from "./welcome-tour";
import { AppUpdate } from "./app-client";
import { logout } from "@/lib/actions";
import type { Member, KrOption, ProjectOption } from "@/lib/queries";

type Me = { id: string; name: string; color: string; role: string; faithMode: boolean; today: string; timezone: string };
type NextPrayer = { name: string; at: string }[];
type Item = { href: string; label: string; icon: typeof Sun; key?: string; count?: "inbox" | "requests" | "both"; match?: string[] };

/** Six places, each with its own tabs inside: fewer choices, clearer flow. */
const MAIN: Item[] = [
  { href: "/", label: "Today", icon: Sun, key: "d" },
  { href: "/tasks", label: "Tasks", icon: ListChecks, key: "t", match: ["/tasks", "/projects", "/calendar"] },
  { href: "/goals", label: "Goals", icon: Target, key: "o", match: ["/goals", "/okrs", "/review"] },
  { href: "/inbox", label: "Inbox", icon: Inbox, key: "i", count: "both", match: ["/inbox", "/requests"] },
  { href: "/pages", label: "Docs", icon: FileText, key: "p", match: ["/pages"] },
  { href: "/team", label: "Team", icon: Users, key: "m", match: ["/team"] },
];
/** Everything the command palette can jump to. */
const ALL: Item[] = [
  ...MAIN,
  { href: "/projects", label: "Projects", icon: FolderKanban },
  { href: "/calendar", label: "Calendar", icon: CalendarDays, key: "c" },
  { href: "/okrs", label: "OKRs", icon: Target },
  { href: "/review", label: "Weekly review", icon: CalendarCheck, key: "w" },
  { href: "/requests", label: "Requests", icon: MessagesSquare, key: "r" },
];

function useNextPrayer(list: NextPrayer) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => { setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t); }, []);
  if (!now || !list.length) return null;
  const next = list.find((p) => new Date(p.at).getTime() > now);
  if (!next) return null;
  return { name: next.name, mins: Math.round((new Date(next.at).getTime() - now) / 60000) };
}
const inText = (m: number) => (m < 60 ? `in ${m} min` : `in ${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ""}`);

export function AppShell({ me, team, krs, projects, counts, prayers, children }: {
  me: Me; team: Member[]; krs: KrOption[]; projects: ProjectOption[]; counts: { inbox: number; requests: number }; prayers: NextPrayer; tz: string; children: React.ReactNode;
}) {
  const path = usePathname();
  const router = useRouter();
  const [palette, setPalette] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const next = useNextPrayer(prayers);

  useEffect(() => setDrawer(false), [path]);

  useEffect(() => {
    let g = false;
    let gTimer: ReturnType<typeof setTimeout>;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      const typing = el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName);
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (document.querySelector("[role=dialog]:not([aria-label='Search'])")) return;
        setPalette((p) => !p); return;
      }
      if (typing || e.metaKey || e.ctrlKey || e.altKey || document.querySelector("[role=dialog]")) return;
      if (g) {
        const hit = ALL.find((n) => n.key === e.key.toLowerCase());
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
    // Live updates: compare a small fingerprint every few seconds; refresh only when something changed.
    let last: string | null = null;
    let busy = false;
    const check = async () => {
      if (busy || document.visibilityState !== "visible" || document.querySelector("[role=dialog]") || document.querySelector(".ProseMirror:focus")) return;
      busy = true;
      try {
        const r = await fetch("/api/pulse", { cache: "no-store" });
        if (r.status === 401) { location.href = "/login"; return; }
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

  const active = (href: string) => {
    if (href === "/") return path === "/";
    const it = MAIN.find((m) => m.href === href);
    return (it?.match ?? [href]).some((m) => path === m || path.startsWith(m + "/"));
  };
  const count = (k?: Item["count"]) => (k === "both" ? counts.inbox + counts.requests : k ? counts[k] : 0);

  const sidebar = (
    <nav aria-label="Main" className="flex h-full flex-col gap-0.5 overflow-y-auto px-3 py-4">
      {MAIN.map(({ href, label, icon: Icon, count: c }) => (
        <Link key={href} href={href} aria-current={active(href) ? "page" : undefined}
          className={clsx("relative flex h-10 items-center gap-3 rounded-md px-3 text-[15px] transition-colors",
            active(href) ? "bg-surface font-semibold text-ink shadow-[var(--shadow-raised)]" : "text-ink-2 hover:bg-[#17231E08] hover:text-ink")}>
          <Icon size={19} strokeWidth={active(href) ? 2.2 : 1.8} className={active(href) ? "text-forest" : ""} />
          <span className="flex-1">{label}</span>
          {count(c) > 0 && <span className="min-w-5 rounded-full bg-urgent px-1.5 text-center text-[11px] font-bold leading-5 text-white">{count(c)}</span>}
        </Link>
      ))}
      {projects.length > 0 && (
        <div className="mt-6">
          <Link href="/projects" className="mb-1 flex items-center justify-between px-3 text-[12px] font-semibold text-ink-3 hover:text-ink">Projects <span className="font-normal">All</span></Link>
          {projects.slice(0, 6).map((p) => (
            <Link key={p.id} href={`/projects/${p.id}`} aria-current={path === `/projects/${p.id}` ? "page" : undefined}
              className={clsx("flex h-8 items-center gap-2.5 rounded-md px-3 text-[14px]", path === `/projects/${p.id}` ? "bg-surface font-medium text-ink shadow-[var(--shadow-raised)]" : "text-ink-2 hover:bg-[#17231E08] hover:text-ink")}>
              <span className="h-2 w-2 flex-none rounded-[3px]" style={{ background: p.color ?? "#0B7A5E" }} aria-hidden />
              <span className="truncate">{p.name}</span>
            </Link>
          ))}
        </div>
      )}
      <div className="mt-auto space-y-2 pt-4">
        <button onClick={() => window.dispatchEvent(new Event("niyyah:tour"))} className="flex h-9 w-full items-center gap-3 rounded-lg px-3 text-ink-2 hover:bg-[#F0F4F2] hover:text-ink">
          <CircleHelp size={18} strokeWidth={1.8} /> Take the tour
        </button>
        {me.faithMode && next && (
          <div className={clsx("rounded-xl px-3 py-2.5", next.mins <= 15 ? "bg-dawn-soft" : "bg-paper")}>
            <p className="text-xs text-ink-3">Next salah</p>
            <p className="font-medium">{next.name} <span className="font-normal text-ink-2">{inText(next.mins)}</span></p>
            {next.mins <= 15 && <p className="mt-0.5 text-xs text-warn-text">Time to wrap up what you're on.</p>}
          </div>
        )}
      </div>
    </nav>
  );

  return (
    <div className="flex min-h-dvh flex-col">
      {/* Top navigation */}
      <header className="sticky top-0 z-40 flex h-[calc(3rem+env(safe-area-inset-top))] flex-none items-center gap-2 border-b border-line bg-surface px-2 pt-[env(safe-area-inset-top)] md:px-3">
        <button className="btn btn-quiet h-8 w-8 px-0 md:hidden" aria-label="Open menu" onClick={() => setDrawer(true)}><MenuIcon size={18} /></button>
        <Link href="/" className="flex items-center gap-2 rounded-sm px-1.5 py-1 hover:bg-line-2" aria-label="Niyyah home">
          <Logo />
          <span className="hidden leading-tight sm:block"><span className="block text-[15px] font-bold tracking-[-0.01em]">Niyyah</span><span className="block text-[11px] text-ink-3">BioReform</span></span>
        </Link>
        <div className="flex min-w-0 flex-1 justify-center px-1 md:px-2">
          <button onClick={() => setPalette(true)} className="flex h-8 w-full min-w-0 max-w-[560px] items-center gap-2 rounded-sm border border-input bg-surface px-2.5 text-ink-3 hover:bg-paper">
            <Search size={15} className="flex-none" /><span className="flex-1 truncate text-left"><span className="md:hidden">Search</span><span className="hidden md:inline">Search tasks, pages, requests</span></span><kbd className="hidden sm:inline-grid">⌘K</kbd>
          </button>
        </div>
        <button onClick={() => askNiyyah()} className="btn btn-line h-8 flex-none gap-1.5 px-2 md:px-2.5" aria-label="Ask Niyyah" title="Ask Niyyah (A)"><AskMark size={17} /><span className="hidden lg:inline">Ask</span></button>
        <div className="hidden md:block"><Menu label="Create" trigger={({ toggle, open }) => (
          <div className="flex">
            <button className="btn btn-primary rounded-r-none pr-2.5" onClick={() => compose({ kind: "task" })}><Plus size={16} /><span className="hidden sm:inline">Create</span></button>
            <button className="btn btn-primary rounded-l-none border-l border-white/25 px-1.5" aria-label="More create options" aria-expanded={open} onClick={toggle}><ChevronDown size={15} /></button>
          </div>
        )}>
          {(close) => <>
            <MenuItem onClick={() => { close(); compose({ kind: "task" }); }}><CircleDot size={15} className="text-ink-3" /> Task <kbd className="ml-auto">C</kbd></MenuItem>
            <MenuItem onClick={() => { close(); compose({ kind: "request", defaults: { reqType: "update" } }); }}><MessageSquareMore size={15} className="text-ink-3" /> Ask for an update <kbd className="ml-auto">U</kbd></MenuItem>
            <MenuItem onClick={() => { close(); compose({ kind: "request", defaults: { reqType: "ticket" } }); }}><LifeBuoy size={15} className="text-ink-3" /> Ticket</MenuItem>
            <MenuItem href="/pages/new" onClick={close}><FileText size={15} className="text-ink-3" /> Page</MenuItem>
            <MenuItem href="/projects?new=1" onClick={close}><FolderKanban size={15} className="text-ink-3" /> Project</MenuItem>
            <MenuItem href="/okrs?new=1" onClick={close}><Target size={15} className="text-ink-3" /> Objective</MenuItem>
          </>}
        </Menu></div>
        <Link href="/inbox" className="btn btn-quiet relative h-8 w-8 flex-none px-0" aria-label={`Notifications${counts.inbox ? `, ${counts.inbox} new` : ""}`}>
          <Bell size={18} />
          {counts.inbox > 0 && <span className="absolute right-0.5 top-0.5 min-w-4 rounded-full bg-urgent px-1 text-[10px] font-bold leading-4 text-white">{counts.inbox > 9 ? "9+" : counts.inbox}</span>}
        </Link>
        <Menu label="Your profile" trigger={({ toggle, open }) => (
          <button onClick={toggle} aria-expanded={open} aria-label="Your profile and settings" className="rounded-full p-0.5 hover:bg-line-2"><Avatar user={me} size={28} /></button>
        )}>
          {() => <>
            <div className="border-b border-line px-3 pb-2 pt-1">
              <p className="font-medium">{me.name}</p>
              <p className="text-xs text-ink-3">{me.role === "admin" ? "Admin" : "Member"}</p>
            </div>
            <MenuItem href="/settings"><Settings size={15} className="text-ink-3" /> Settings</MenuItem>
            <form action={logout}><MenuItem><LogOut size={15} className="text-ink-3" /> Sign out</MenuItem></form>
          </>}
        </Menu>
      </header>

      <AppUpdate />
      <div className="flex flex-1">
        <aside className="sticky top-12 hidden h-[calc(100dvh-48px)] w-60 flex-none border-r border-line bg-[#EEF2F0] md:block">{sidebar}</aside>
        <main className="min-w-0 flex-1 overflow-x-clip pb-24 md:pb-0">{children}</main>
      </div>

      {/* Mobile drawer */}
      {drawer && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-label="Menu">
          <div className="absolute inset-0 bg-[#050C1F75]" onClick={() => setDrawer(false)} />
          <div className="sheet absolute inset-y-0 left-0 w-72 bg-surface pt-[env(safe-area-inset-top)] shadow-[var(--shadow-overlay)]">
            <div className="flex h-12 items-center justify-between border-b border-line px-3">
              <span className="flex items-center gap-2 font-semibold"><Logo /> Niyyah</span>
              <button className="btn btn-quiet h-8 w-8 px-0" aria-label="Close menu" onClick={() => setDrawer(false)}><X size={18} /></button>
            </div>
            <div className="h-[calc(100%-48px)]">{sidebar}</div>
          </div>
        </div>
      )}

      {/* Mobile bottom bar */}
      <nav className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-around border-t border-line bg-surface px-2 pb-[env(safe-area-inset-bottom)] md:hidden" aria-label="Quick">
        {[MAIN[0], MAIN[1]].map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} className={clsx("flex flex-col items-center gap-0.5 px-3 py-2 text-[11px]", active(href) ? "text-forest" : "text-ink-3")}><Icon size={20} />{label}</Link>
        ))}
        {[MAIN[2], MAIN[3]].map(({ href, label, icon: Icon, count: c }) => (
          <Link key={href} href={href} className={clsx("relative flex flex-col items-center gap-0.5 px-3 py-2 text-[11px]", active(href) ? "text-forest" : "text-ink-3")}>
            <Icon size={20} />{label}
            {count(c) > 0 && <span className="absolute right-2 top-1 h-2 w-2 rounded-full bg-urgent" />}
          </Link>
        ))}
      </nav>

      <Composer me={me} team={team} krs={krs} projects={projects} />
      <Toaster />
      <NativeBridge />
      <Assistant meName={me.name} today={me.today} faith={me.faithMode} admin={me.role === "admin"} />
      <QuickButton />
      <WelcomeTour faith={me.faithMode} name={me.name} />
      <Palette open={palette} onClose={() => setPalette(false)} />
    </div>
  );
}

export function Logo({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <rect width="64" height="64" rx="12" fill="#0B7A5E" />
      <path d="M13 43a19 19 0 0 1 38 0" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
      <circle cx="40" cy="26" r="5.5" fill="#F2B544" />
    </svg>
  );
}

type Hit = { kind: "task" | "request" | "page" | "project"; ref: string; title: string; href: string; status: string };
const KIND_ICON = { task: CircleDot, request: MessagesSquare, page: FileText, project: FolderKanban };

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
  // the server already matched results; only the built-in commands are filtered here
  const term = q.trim().toLowerCase();
  const show = (label: string) => !term || label.toLowerCase().includes(term);
  const make = (kind: "task" | "request", reqType?: string) => { onClose(); setTimeout(() => compose({ kind, defaults: reqType ? { reqType } : undefined }), 20); };
  const item = "flex h-9 cursor-pointer items-center gap-2.5 rounded-sm px-2.5 text-ink";
  const group = "[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:text-ink-3";

  return (
    <Modal open={open} onClose={onClose} label="Search" width={640}>
      <Command label="Search" shouldFilter={false} className="overflow-hidden rounded-lg">
        <div className="flex items-center gap-2 border-b border-line px-4">
          <Search size={16} className="text-ink-3" />
          <Command.Input autoFocus value={q} onValueChange={setQ} placeholder="Search tasks, pages, requests and projects" className="h-12 flex-1 bg-transparent text-[15px] outline-none placeholder:text-ink-3 focus-visible:outline-none" />
          <kbd>esc</kbd>
        </div>
        <Command.List className="max-h-[400px] overflow-y-auto p-2">
          {term.length >= 2 && !hits.length && <p className="px-3 py-4 text-center text-ink-3">No tasks, pages or requests match “{q}”.</p>}
          {hits.length > 0 && (
            <Command.Group heading="Results" className={group}>
              {hits.map((h) => {
                const Icon = KIND_ICON[h.kind];
                return (
                  <Command.Item key={h.href} value={`${h.ref} ${h.title}`} onSelect={() => go(h.href)} className={item}>
                    <Icon size={15} className="text-ink-3" />
                    <span className="flex-1 truncate">{h.title}</span>
                    <span className="text-xs text-ink-3">{h.ref}</span>
                  </Command.Item>
                );
              })}
            </Command.Group>
          )}
          <Command.Group heading="Create" className={group}>
            {show("New task") && <Command.Item onSelect={() => make("task")} className={item}><CircleDot size={15} className="text-ink-3" /> New task <kbd className="ml-auto">C</kbd></Command.Item>}
            {show("Ask someone for an update") && <Command.Item onSelect={() => make("request", "update")} className={item}><MessageSquareMore size={15} className="text-ink-3" /> Ask someone for an update <kbd className="ml-auto">U</kbd></Command.Item>}
            {show("Raise a ticket") && <Command.Item onSelect={() => make("request", "ticket")} className={item}><LifeBuoy size={15} className="text-ink-3" /> Raise a ticket</Command.Item>}
            {show("New page") && <Command.Item onSelect={() => go("/pages/new")} className={item}><FileText size={15} className="text-ink-3" /> New page</Command.Item>}
            {show("New objective") && <Command.Item onSelect={() => go("/okrs?new=1")} className={item}><Target size={15} className="text-ink-3" /> New objective</Command.Item>}
          </Command.Group>
          <Command.Group heading="Go to" className={group}>
            {ALL.filter((n) => show(n.label)).map(({ href, label, icon: Icon, key }) => (
              <Command.Item key={href} onSelect={() => go(href)} className={item}><Icon size={15} className="text-ink-3" /> {label} {key && <span className="ml-auto flex gap-1"><kbd>G</kbd><kbd>{key.toUpperCase()}</kbd></span>}</Command.Item>
            ))}
            <Command.Item onSelect={() => go("/settings")} className={item}><Settings size={15} className="text-ink-3" /> Settings</Command.Item>
          </Command.Group>
        </Command.List>
      </Command>
    </Modal>
  );
}
