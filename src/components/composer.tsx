"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { Target, CircleDot, MessageSquareMore, LifeBuoy, Repeat } from "lucide-react";
import { Modal, ModalHead, Avatar, PriorityIcon } from "./ui";
import { createRequest, createRoutine, createTask } from "@/lib/actions";
import type { Member, KrOption, ProjectOption } from "@/lib/queries";
import type { Prayer } from "@/db/schema";

type Me = { id: string; faithMode: boolean; today: string };
type Kind = "task" | "request";

const BLOCK_WORDS: Record<string, Prayer> = {
  fajr: "fajr", morning: "fajr", dhuhr: "dhuhr", zuhr: "dhuhr", midday: "dhuhr", asr: "asr", afternoon: "asr",
  maghrib: "maghrib", evening: "maghrib", isha: "isha", night: "isha",
};

function addDays(date: string, n: number) {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** Pulls @person, !priority, ^part-of-day and today/tomorrow out of a line of text. */
export function parseQuick(text: string, team: Member[], today: string) {
  const out: { assigneeId?: string; priority?: string; block?: Prayer; dueDate?: string; title: string } = { title: text };
  let t = " " + text + " ";
  t = t.replace(/\s@([\p{L}.]+)/gu, (m, name: string) => {
    const hit = team.find((u) => u.name.toLowerCase().split(/\s+/).some((p) => p.startsWith(name.toLowerCase())) || u.email.startsWith(name.toLowerCase()));
    if (hit) { out.assigneeId = hit.id; return " "; }
    return m;
  });
  t = t.replace(/\s!(urgent|high|low|normal)\b/gi, (_, p: string) => { out.priority = p.toLowerCase(); return " "; });
  t = t.replace(/\s\^(\w+)/g, (m, w: string) => { const b = BLOCK_WORDS[w.toLowerCase()]; if (b) { out.block = b; return " "; } return m; });
  t = t.replace(/\s(today|tod)\b/gi, () => { out.dueDate = today; return " "; });
  t = t.replace(/\s(tomorrow|tmrw|tmr)\b/gi, () => { out.dueDate = addDays(today, 1); return " "; });
  out.title = t.replace(/\s+/g, " ").trim();
  return out;
}

export function Composer({ me, team, krs, projects }: { me: Me; team: Member[]; krs: KrOption[]; projects: ProjectOption[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<Kind>("task");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [another, setAnother] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);

  const blank = useCallback(() => ({
    title: "", description: "", assigneeId: me.id, priority: "normal", dueDate: me.today as string | "", block: "" as Prayer | "",
    keyResultId: "", projectId: "", repeat: "none" as "none" | "daily" | "monsat" | "weekly" | "monthly", reqType: "update" as "update" | "ticket", toId: team.find((u) => u.id !== me.id)?.id ?? me.id, taskId: "",
  }), [me, team]);
  const [f, setF] = useState(blank);
  const set = (patch: Partial<ReturnType<typeof blank>>) => setF((s) => ({ ...s, ...patch }));

  useEffect(() => {
    const onCompose = (e: Event) => {
      const d = (e as CustomEvent).detail as { kind: Kind; defaults?: Record<string, string> };
      setKind(d.kind);
      setF({ ...blank(), ...(d.defaults ?? {}) });
      setError(null);
      setOpen(true);
    };
    window.addEventListener("niyyah:compose", onCompose);
    return () => window.removeEventListener("niyyah:compose", onCompose);
  }, [blank]);

  const parsed = useMemo(() => parseQuick(f.title, team, me.today), [f.title, team, me.today]);
  const assignee = parsed.assigneeId ?? f.assigneeId;
  const priority = parsed.priority ?? f.priority;
  const block = parsed.block ?? f.block;
  const due = parsed.dueDate ?? f.dueDate;
  const toId = parsed.assigneeId ?? f.toId;

  const blocks: [Prayer, string][] = me.faithMode
    ? [["fajr", "After Fajr"], ["dhuhr", "After Dhuhr"], ["asr", "After Asr"], ["maghrib", "After Maghrib"], ["isha", "After Isha"]]
    : [["fajr", "Morning"], ["dhuhr", "Midday"], ["asr", "Afternoon"], ["maghrib", "Evening"], ["isha", "Night"]];

  const submit = () => {
    const title = parsed.title;
    if (!title) { setError("Write what needs doing first."); return; }
    setError(null);
    start(async () => {
      try {
        if (kind === "task" && f.repeat !== "none") {
          const base = due || me.today;
          const [y, m, d] = base.split("-").map(Number);
          const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
          const days = f.repeat === "daily" ? [0, 1, 2, 3, 4, 5, 6] : f.repeat === "monsat" ? [1, 2, 3, 4, 5, 6] : f.repeat === "weekly" ? [wd] : [];
          await createRoutine({
            title, description: f.description || null, assigneeId: assignee, priority: priority as "normal",
            block: (block || null) as Prayer | null, keyResultId: f.keyResultId || null, days, monthDay: f.repeat === "monthly" ? d : null,
          });
          setOpen(false);
        } else if (kind === "task") {
          const r = await createTask({
            title, description: f.description || null, assigneeId: assignee, priority: priority as "normal",
            dueDate: due || null, block: (block || null) as Prayer | null, keyResultId: f.keyResultId || null, projectId: f.projectId || null,
          });
          if (another) { setF({ ...blank(), keyResultId: f.keyResultId }); titleRef.current?.focus(); }
          else { setOpen(false); if (location.pathname.startsWith("/tasks/")) router.push(`/tasks/${r.number}`); }
        } else {
          const r = await createRequest({
            type: f.reqType, title, body: f.description || null, toId, priority: priority as "normal",
            dueDate: due || null, keyResultId: f.keyResultId || null, taskId: f.taskId || null,
          });
          setOpen(false);
          router.push(`/requests/${r.number}`);
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : "Couldn't save. Check your connection and try again.");
      }
    });
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); submit(); }
  };

  const others = team.filter((u) => u.id !== me.id);

  return (
    <Modal open={open} onClose={() => setOpen(false)} label={kind === "task" ? "New task" : "New request"} width={620}>
      <div onKeyDown={onKey}>
        <ModalHead title={kind === "task" ? "New task" : f.reqType === "update" ? "Ask for an update" : "Raise a ticket"} onClose={() => setOpen(false)} />
        <div className="flex gap-1 px-5 pt-3" role="tablist">
          {([["task", "Task", CircleDot], ["update", "Ask for update", MessageSquareMore], ["ticket", "Ticket", LifeBuoy]] as const).map(([k, label, Icon]) => {
            const active = k === "task" ? kind === "task" : kind === "request" && f.reqType === k;
            return (
              <button key={k} role="tab" aria-selected={active}
                onClick={() => { if (k === "task") setKind("task"); else { setKind("request"); set({ reqType: k }); } }}
                className={clsx("btn h-7 px-2.5 text-[13px]", active ? "bg-sage text-forest" : "btn-quiet")}>
                <Icon size={14} /> {label}
              </button>
            );
          })}
        </div>
        <div className="space-y-3 px-6 py-3">
          <input ref={titleRef} autoFocus value={f.title} onChange={(e) => set({ title: e.target.value })}
            placeholder={kind === "task" ? "Send revised quote to Ownly @rehan tomorrow !high" : f.reqType === "update" ? "Where are we on the RAKEZ licence?" : "Label printer at Kothur is jamming"}
            className="w-full bg-transparent font-display text-[19px] focus-visible:outline-none font-medium outline-none placeholder:text-ink-3/60" aria-label="Title" />
          <textarea value={f.description} onChange={(e) => set({ description: e.target.value })} rows={3}
            placeholder={kind === "task" ? "Add details (optional)" : "Context, links, what you need back"} className="field resize-none" aria-label="Details" />

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <label className="block">
              <span className="mb-1 block text-xs text-ink-3">{kind === "task" ? "Assignee" : "To"}</span>
              <select className="field h-9 py-0" value={kind === "task" ? assignee : toId}
                onChange={(e) => (kind === "task" ? set({ assigneeId: e.target.value }) : set({ toId: e.target.value }))}>
                {(kind === "task" ? team : others.length ? others : team).map((u) => <option key={u.id} value={u.id}>{u.id === me.id ? `${u.name} (me)` : u.name}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-xs text-ink-3">{kind === "task" ? "Due" : "Needed by"}</span>
              <input type="date" className="field h-9 py-0" value={due} onChange={(e) => set({ dueDate: e.target.value })} />
            </label>
            {kind === "task" ? (
              <label className="block">
                <span className="mb-1 block text-xs text-ink-3">Part of day</span>
                <select className="field h-9 py-0" value={block} onChange={(e) => set({ block: e.target.value as Prayer })}>
                  <option value="">Anytime</option>
                  {blocks.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </label>
            ) : <div className="hidden sm:block" />}
            <label className="block">
              <span className="mb-1 block text-xs text-ink-3">Priority</span>
              <select className="field h-9 py-0" value={priority} onChange={(e) => set({ priority: e.target.value })}>
                <option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option>
              </select>
            </label>
          </div>

          {kind === "task" && projects.length > 0 && (
            <label className="block">
              <span className="mb-1 block text-xs text-ink-3">Project</span>
              <select className="field h-9 py-0" value={f.projectId} onChange={(e) => set({ projectId: e.target.value })}>
                <option value="">No project</option>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
          )}
          <div className={kind === "task" ? "grid gap-2 sm:grid-cols-[1fr_190px]" : ""}>
          <label className="block">
            <span className="mb-1 flex items-center gap-1.5 text-xs text-ink-3"><Target size={12} /> Moves which key result?</span>
            <select className="field h-9 py-0" value={f.keyResultId} onChange={(e) => set({ keyResultId: e.target.value })}>
              <option value="">{kind === "task" ? "None, one-time task" : "Not linked"}</option>
              {krs.map((k) => <option key={k.id} value={k.id}>{k.quarter} · {k.objective} → {k.title}</option>)}
            </select>
          </label>
          {kind === "task" && (
            <label className="block">
              <span className="mb-1 flex items-center gap-1.5 text-xs text-ink-3"><Repeat size={12} /> Repeat</span>
              <select className="field h-9 py-0" value={f.repeat} onChange={(e) => set({ repeat: e.target.value as "none" })}>
                <option value="none">Doesn't repeat</option>
                <option value="daily">Every day</option>
                <option value="monsat">Mon to Sat</option>
                <option value="weekly">Every {["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][(() => { const [y, m, d] = (due || me.today).split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); })()]}</option>
                <option value="monthly">Monthly on day {Number((due || me.today).slice(8))}</option>
              </select>
            </label>
          )}
          </div>

          {(parsed.assigneeId || parsed.priority || parsed.block || parsed.dueDate) && (
            <p className="flex flex-wrap items-center gap-2 text-xs text-ink-3">
              Picked up from your text:
              {parsed.assigneeId && <span className="inline-flex items-center gap-1 rounded bg-sage px-1.5 py-0.5 text-forest"><Avatar user={team.find((u) => u.id === parsed.assigneeId)} size={14} />{team.find((u) => u.id === parsed.assigneeId)?.name}</span>}
              {parsed.priority && <span className="inline-flex items-center gap-1 rounded bg-sage px-1.5 py-0.5 text-forest"><PriorityIcon p={parsed.priority} />{parsed.priority}</span>}
              {parsed.block && <span className="rounded bg-sage px-1.5 py-0.5 text-forest">{blocks.find((b) => b[0] === parsed.block)?.[1]}</span>}
              {parsed.dueDate && <span className="rounded bg-sage px-1.5 py-0.5 text-forest">{parsed.dueDate === me.today ? "today" : "tomorrow"}</span>}
            </p>
          )}
          {error && <p className="text-sm text-urgent" role="alert">{error}</p>}
        </div>
        <div className="flex items-center justify-between px-6 pb-5 pt-3">
          <p className="hidden text-xs text-ink-3 sm:block">Type <b>@name</b>, <b>!high</b>, <b>^asr</b> or <b>tomorrow</b> in the title</p>
          <div className="flex items-center gap-3">
            {kind === "task" && f.repeat === "none" && (
              <label className="flex items-center gap-1.5 text-xs text-ink-2"><input type="checkbox" checked={another} onChange={(e) => setAnother(e.target.checked)} className="accent-forest" /> Create another</label>
            )}
            <button className="btn btn-primary" onClick={submit} disabled={pending}>
              {pending ? "Saving…" : kind === "task" ? (f.repeat !== "none" ? "Create routine" : "Create task") : f.reqType === "update" ? "Send request" : "Raise ticket"}
              <kbd className="border-white/30 bg-white/10 text-white/80">⌘↵</kbd>
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
