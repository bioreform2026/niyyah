"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { Timer, Target, CircleDot, MessageSquareMore, LifeBuoy, Repeat, X, CalendarDays, Clock, Bell, ChevronDown, Flag, FolderKanban } from "lucide-react";
import { Modal, Avatar, PriorityIcon, toast } from "./ui";
import { createRequest, createRoutine, createTask, deleteTask } from "@/lib/actions";
import { parseQuick, addDays, prettyDate, prettyTime, type Kind as Found } from "@/lib/quick";
import type { Member, KrOption, ProjectOption } from "@/lib/queries";
import type { Prayer } from "@/db/schema";

type Me = { id: string; faithMode: boolean; today: string; timezone?: string };
type Kind = "task" | "request";
type RepeatKind = "none" | "daily" | "monsat" | "weekly" | "monthly";

const REMIND: [number, string][] = [[0, "At the time"], [10, "10 min before"], [30, "30 min before"], [60, "1 hour before"], [1440, "1 day before"]];
const EXAMPLES = ["Call TSK about credit terms tomorrow 11am", "Send Zepto samples fri 5pm !high", "Review CFO file after asr", "Standup notes every day 10:00"];

function nowMinutes(tz?: string) {
  const p = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date());
  const [h, m] = p.split(":").map(Number);
  return h * 60 + m;
}

const DURS: [string, string][] = [["0.25", "15 min"], ["0.5", "30 min"], ["0.75", "45 min"], ["1", "1 hour"], ["1.5", "1½ hours"], ["2", "2 hours"], ["3", "3 hours"], ["4", "4 hours"], ["6", "6 hours"], ["8", "A full day"]];

export function Composer({ me, team, krs, projects }: { me: Me; team: Member[]; krs: KrOption[]; projects: ProjectOption[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<Kind>("task");
  const [more, setMore] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [ignore, setIgnore] = useState<Set<Found>>(new Set());
  const titleRef = useRef<HTMLInputElement>(null);

  const blank = useCallback(() => ({
    title: "", description: "", assigneeId: me.id, priority: "normal", dueDate: "" as string, dueTime: "" as string, remindBefore: 0, block: "" as Prayer | "",
    keyResultId: "", projectId: "", repeat: "none" as RepeatKind, estimate: "", spent: "", reqType: "update" as "update" | "ticket", toId: team.find((u) => u.id !== me.id)?.id ?? me.id, taskId: "",
  }), [me, team]);
  const [f, setF] = useState(blank);
  const set = (patch: Partial<ReturnType<typeof blank>>) => setF((s) => ({ ...s, ...patch }));

  useEffect(() => {
    const onCompose = (e: Event) => {
      const d = (e as CustomEvent).detail as { kind: Kind; defaults?: Record<string, string> };
      setKind(d.kind);
      setF({ ...blank(), ...(d.defaults ?? {}) });
      setIgnore(new Set());
      setMore(d.kind === "request");
      setError(null);
      setOpen(true);
    };
    window.addEventListener("niyyah:compose", onCompose);
    return () => window.removeEventListener("niyyah:compose", onCompose);
  }, [blank]);

  const p = useMemo(() => parseQuick(f.title, { today: me.today, nowMinutes: nowMinutes(me.timezone), team, projects, faith: me.faithMode, ignore }),
    [f.title, me, team, projects, ignore]);

  // what the text says wins over the pickers, until someone sets a picker on purpose
  const assignee = p.assigneeId ?? f.assigneeId;
  const priority = p.priority ?? f.priority;
  const due = p.dueDate ?? f.dueDate;
  const time = p.dueTime ?? f.dueTime;
  const block = p.block ?? f.block;
  const projectId = p.projectId ?? f.projectId;
  const repeat: RepeatKind = p.repeat ?? f.repeat;
  const remindBefore = p.remindBefore ?? f.remindBefore;
  const estimate = p.estimate ?? (f.estimate ? Number(f.estimate) : null);
  const toId = p.assigneeId ?? f.toId;

  /** A picker was used: drop the matching words from the text so the two never disagree. */
  const pick = (k: Found, patch: Partial<ReturnType<typeof blank>>) => {
    const hit = p.found.find((x) => x.kind === k);
    setF((s) => ({ ...s, ...patch, title: hit ? s.title.replace(hit.text, " ").replace(/\s+/g, " ").trimStart() : s.title }));
    titleRef.current?.focus();
  };

  const parsedKind = (k: Found) => p.found.find((x) => x.kind === k)?.text;

  const blocks: [Prayer, string][] = me.faithMode
    ? [["fajr", "After Fajr"], ["dhuhr", "After Dhuhr"], ["asr", "After Asr"], ["maghrib", "After Maghrib"], ["isha", "After Isha"]]
    : [["fajr", "Morning"], ["dhuhr", "Midday"], ["asr", "Afternoon"], ["maghrib", "Evening"], ["isha", "Night"]];

  const close = () => setOpen(false);

  const submit = (keepOpen = false) => {
    const title = p.title;
    if (!title) { setError("Write what needs doing first."); titleRef.current?.focus(); return; }
    setError(null);
    start(async () => {
      try {
        if (kind === "task" && repeat !== "none") {
          const base = due || me.today;
          const [y, m, d] = base.split("-").map(Number);
          const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
          const days = repeat === "daily" ? [0, 1, 2, 3, 4, 5, 6] : repeat === "monsat" ? [1, 2, 3, 4, 5, 6] : repeat === "weekly" ? [wd] : [];
          await createRoutine({
            title, description: f.description || null, assigneeId: assignee, priority: priority as "normal",
            block: (block || null) as Prayer | null, keyResultId: f.keyResultId || null, days, monthDay: repeat === "monthly" ? d : null,
          });
          close();
          window.dispatchEvent(new Event("niyyah:task-added"));
          toast({ text: `Routine added: ${title}`, href: "/tasks?view=routines" });
        } else if (kind === "task") {
          const r = await createTask({
            title, description: f.description || null, assigneeId: assignee, priority: priority as "normal",
            dueDate: due || null, dueTime: time || null, remindBefore: time ? remindBefore : undefined, estimate: p.estimate ?? (f.estimate ? Number(f.estimate) : null), hours: f.spent ? Number(f.spent) : undefined,
            block: (block || null) as Prayer | null, keyResultId: f.keyResultId || null, projectId: projectId || null,
          });
          const whom = assignee !== me.id ? ` for ${team.find((u) => u.id === assignee)?.name.split(" ")[0]}` : "";
          const when = due ? ` · ${prettyDate(due, me.today)}${time ? " " + prettyTime(time) : ""}` : "";
          window.dispatchEvent(new Event("niyyah:task-added"));
          toast({ text: `Added${whom}${when}: ${title.length > 48 ? title.slice(0, 46) + "…" : title}`, href: `/tasks/${r.number}`, action: { label: "Undo", run: () => deleteTask(r.id, { stay: true }).then(() => { toast({ text: "Removed" }); router.refresh(); }) } });
          if (keepOpen) { setF({ ...blank(), keyResultId: f.keyResultId, projectId: f.projectId }); setIgnore(new Set()); titleRef.current?.focus(); }
          else close();
        } else {
          const r = await createRequest({
            type: f.reqType, title, body: f.description || null, toId, priority: priority as "normal",
            dueDate: due || null, keyResultId: f.keyResultId || null, taskId: f.taskId || null,
          });
          close();
          router.push(`/requests/${r.number}`);
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : "Couldn't save. Check your connection and try again.");
      }
    });
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
    // Enter saves from the title line; in the details box it needs ⌘/Ctrl
    const inTitle = e.target === titleRef.current;
    if (inTitle || e.metaKey || e.ctrlKey) { e.preventDefault(); submit(e.shiftKey); }
  };

  const others = team.filter((u) => u.id !== me.id);
  const who = team.find((u) => u.id === (kind === "task" ? assignee : toId));
  const placeholder = kind === "task" ? "What needs doing?" : f.reqType === "update" ? "What do you need an update on?" : "What's broken or needed?";
  const [example] = useState(() => EXAMPLES[Math.floor(Math.random() * EXAMPLES.length)]);

  return (
    <Modal open={open} onClose={close} label={kind === "task" ? "New task" : "New request"} width={600}>
      <div onKeyDown={onKey}>
        <div className="flex items-center justify-between gap-2 px-4 pt-3 md:px-5">
          <div className="flex gap-1" role="tablist" aria-label="What are you adding?">
            {([["task", "Task", CircleDot], ["update", "Ask for update", MessageSquareMore], ["ticket", "Ticket", LifeBuoy]] as const).map(([k, label, Icon]) => {
              const active = k === "task" ? kind === "task" : kind === "request" && f.reqType === k;
              return (
                <button key={k} role="tab" aria-selected={active}
                  onClick={() => { if (k === "task") setKind("task"); else { setKind("request"); set({ reqType: k }); setMore(true); } titleRef.current?.focus(); }}
                  className={clsx("btn h-7 px-2.5 text-[13px]", active ? "bg-sage text-forest" : "btn-quiet")}>
                  <Icon size={14} /> {label}
                </button>
              );
            })}
          </div>
          <button className="btn btn-quiet h-7 w-7 px-0" onClick={close} aria-label="Close"><X size={16} /></button>
        </div>

        <div className="px-4 pb-2 pt-3 md:px-6">
          <input ref={titleRef} autoFocus value={f.title} onChange={(e) => set({ title: e.target.value })} enterKeyHint="done" autoComplete="off"
            placeholder={placeholder} aria-label="Title" aria-describedby="qa-hint"
            className="w-full bg-transparent text-[24px] font-semibold tracking-[-0.025em] outline-none placeholder:text-ink-3/60 bare-input" />

          <p className="mt-1 min-h-5 truncate text-[12px] text-ink-3" aria-live="polite" id="qa-hint">
            {p.found.length ? <>Saves as <b className="font-semibold text-ink-2">{p.title || "…"}</b></> : !f.title ? <>Try “{example}”</> : null}
          </p>
        </div>

        {/* one-tap pickers, for when typing is a pain */}
        <div className="flex gap-1.5 overflow-x-auto px-4 pb-3 md:flex-wrap md:px-6 [&::-webkit-scrollbar]:hidden">
          {p.found.filter((x) => !["date", "time", "assignee", "priority"].includes(x.kind)).map((x) => (
            <span key={x.kind} className="chip chip-on">{x.label}<Unparse k={x.kind} text={x.text} onClick={() => setIgnore((s) => new Set(s).add(x.kind))} /></span>
          ))}
          <Chip on={due === me.today} onClick={() => pick("date", { dueDate: due === me.today ? "" : me.today })}>Today</Chip>
          <Chip on={due === addDays(me.today, 1)} onClick={() => pick("date", { dueDate: due === addDays(me.today, 1) ? "" : addDays(me.today, 1) })}>Tomorrow</Chip>
          <label className={clsx("chip relative", due && due !== me.today && due !== addDays(me.today, 1) && "chip-on")}>
            <CalendarDays size={13} />{due && due !== me.today && due !== addDays(me.today, 1) ? prettyDate(due, me.today) : "Date"}
            <input type="date" className="absolute inset-0 opacity-0" value={due} min={me.today} onChange={(e) => pick("date", { dueDate: e.target.value })} aria-label="Due date" />
            {parsedKind("date") && due !== me.today && due !== addDays(me.today, 1) && <Unparse k="date" text={parsedKind("date")!} onClick={() => setIgnore((s) => new Set(s).add("date"))} />}
          </label>
          {kind === "task" && (
            <label className={clsx("chip relative", time && "chip-on")}>
              <Clock size={13} />{time ? prettyTime(time) : "At a time"}
              <input type="time" className="absolute inset-0 opacity-0" value={time} onChange={(e) => pick("time", { dueTime: e.target.value, dueDate: due || me.today })} aria-label="Time" />
              {parsedKind("time") && <Unparse k="time" text={parsedKind("time")!} onClick={() => setIgnore((s) => new Set(s).add("time"))} />}
            </label>
          )}
          <label className={clsx("chip relative", (kind === "task" ? assignee !== me.id : true) && "chip-on")}>
            <Avatar user={who} size={16} />{kind === "task" && assignee === me.id ? "Me" : who?.name.split(" ")[0]}<ChevronDown size={12} />
            <select className="absolute inset-0 opacity-0" value={kind === "task" ? assignee : toId} aria-label={kind === "task" ? "Assignee" : "To"}
              onChange={(e) => pick("assignee", kind === "task" ? { assigneeId: e.target.value } : { toId: e.target.value })}>
              {(kind === "task" ? team : others.length ? others : team).map((u) => <option key={u.id} value={u.id}>{u.id === me.id ? `${u.name} (me)` : u.name}</option>)}
            </select>
            {parsedKind("assignee") && <Unparse k="assignee" text={parsedKind("assignee")!} onClick={() => setIgnore((s) => new Set(s).add("assignee"))} />}
          </label>
          <label className={clsx("chip relative", priority !== "normal" && "chip-on")}>
            {priority !== "normal" ? <PriorityIcon p={priority} /> : <Flag size={13} />}{priority === "normal" ? "Priority" : priority[0].toUpperCase() + priority.slice(1)}
            <select className="absolute inset-0 opacity-0" value={priority} onChange={(e) => pick("priority", { priority: e.target.value })} aria-label="Priority">
              <option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option>
            </select>
            {parsedKind("priority") && <Unparse k="priority" text={parsedKind("priority")!} onClick={() => setIgnore((s) => new Set(s).add("priority"))} />}
          </label>
          {kind === "task" && (
            <label className={clsx("chip relative", estimate && "chip-on")} title="How long it will take">
              <Timer size={13} />{estimate ? `Takes ${DURS.find(([v]) => Number(v) === estimate)?.[1] ?? `${estimate}h`}` : "How long"}<ChevronDown size={12} />
              <select className="absolute inset-0 opacity-0" value={estimate ? String(estimate) : ""} onChange={(e) => pick("estimate", { estimate: e.target.value })} aria-label="How long it will take">
                <option value="">Not sure</option>{DURS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
              {parsedKind("estimate") && <Unparse k="estimate" text={parsedKind("estimate")!} onClick={() => setIgnore((s) => new Set(s).add("estimate"))} />}
            </label>
          )}
          <button className={clsx("chip", more && "chip-on")} onClick={() => setMore((m) => !m)} aria-expanded={more}>More<ChevronDown size={12} className={clsx("transition-transform", more && "rotate-180")} /></button>
        </div>

        {more && (
          <div className="space-y-3 border-t border-line px-4 py-3 md:px-6">
            <textarea value={f.description} onChange={(e) => set({ description: e.target.value })} rows={3}
              placeholder={kind === "task" ? "Details, links, notes" : "Context, links, what you need back"} className="field resize-none" aria-label="Details" />
            {kind === "task" && (
              <div className="rounded-[12px] bg-surface-2 p-3">
                <p className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold"><Timer size={13} /> Time</p>
                <div className="grid grid-cols-2 gap-2">
                  <Field label="How long will it take?">
                    <select className="field h-9 bg-surface py-0" value={estimate ? String(estimate) : ""} onChange={(e) => pick("estimate", { estimate: e.target.value })}>
                      <option value="">Not sure</option>{DURS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </select>
                  </Field>
                  <Field label="Already spent on it">
                    <select className="field h-9 bg-surface py-0" value={f.spent} onChange={(e) => set({ spent: e.target.value })}>
                      <option value="">Nothing yet</option>{DURS.slice(0, 7).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </select>
                  </Field>
                </div>
                <p className="mt-2 text-[12px] text-ink-3">You can also type “~2h” in the title. Start a timer from the task once you begin.</p>
              </div>
            )}
            {kind === "task" && (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                <Field label="Part of day">
                  <select className="field h-9 py-0" value={block} onChange={(e) => pick("block", { block: e.target.value as Prayer })}>
                    <option value="">Anytime</option>
                    {blocks.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                </Field>
                <Field label={<><Bell size={12} /> Reminder</>}>
                  <select className="field h-9 py-0" value={remindBefore} disabled={!time} onChange={(e) => pick("remind", { remindBefore: Number(e.target.value) })}>
                    {REMIND.map(([v, l]) => <option key={v} value={v}>{time ? l : "Set a time first"}</option>)}
                  </select>
                </Field>
                <Field label={<><Repeat size={12} /> Repeat</>}>
                  <select className="field h-9 py-0" value={repeat} onChange={(e) => pick("repeat", { repeat: e.target.value as RepeatKind })}>
                    <option value="none">Doesn't repeat</option>
                    <option value="daily">Every day</option>
                    <option value="monsat">Mon to Sat</option>
                    <option value="weekly">Every {["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][(() => { const [y, m, d] = (due || me.today).split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); })()]}</option>
                    <option value="monthly">Monthly on day {Number((due || me.today).slice(8))}</option>
                  </select>
                </Field>
                {projects.length > 0 && (
                  <Field label={<><FolderKanban size={12} /> Project</>} wide>
                    <select className="field h-9 py-0" value={projectId} onChange={(e) => pick("project", { projectId: e.target.value })}>
                      <option value="">No project</option>
                      {projects.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                    </select>
                  </Field>
                )}
              </div>
            )}
            <Field label={<><Target size={12} /> Moves which key result?</>}>
              <select className="field h-9 py-0" value={f.keyResultId} onChange={(e) => set({ keyResultId: e.target.value })}>
                <option value="">{kind === "task" ? "None, one-time task" : "Not linked"}</option>
                {krs.map((k) => <option key={k.id} value={k.id}>{k.quarter} · {k.objective} → {k.title}</option>)}
              </select>
            </Field>
          </div>
        )}

        {error && <p className="px-4 pb-2 text-sm text-urgent md:px-6" role="alert">{error}</p>}
        <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-3 md:px-6">
          <p className="hidden text-[12px] text-ink-3 md:block">
            <b className="font-semibold text-ink-2">@name</b> assigns · <b className="font-semibold text-ink-2">!high</b> · <b className="font-semibold text-ink-2">#project</b> · <b className="font-semibold text-ink-2">~2h</b> takes · <kbd>⇧</kbd><kbd>↵</kbd> adds another
          </p>
          <button className="btn btn-primary ml-auto h-10 px-5 md:h-8 md:px-3" onClick={() => submit(false)} disabled={pending}>
            {pending ? "Adding…" : kind === "task" ? (repeat !== "none" ? "Add routine" : "Add task") : f.reqType === "update" ? "Send request" : "Raise ticket"}
            <kbd className="hidden border-white/30 bg-white/10 text-on-forest/80 md:inline">↵</kbd>
          </button>
        </div>
      </div>
    </Modal>
  );
}

/** Small × on a chip whose value came from the typed words: keeps those words in the title instead. */
function Unparse({ k, text, onClick }: { k: string; text: string; onClick: () => void }) {
  return (
    <button type="button" data-k={k} className="relative z-10 -mr-1.5 grid h-5 w-5 place-items-center rounded-sm hover:bg-sage" aria-label={`Keep “${text}” in the title`}
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); onClick(); }}><X size={11} /></button>
  );
}

function Chip({ on, onClick, children }: { on?: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" className={clsx("chip", on && "chip-on")} aria-pressed={on} onClick={onClick}>{children}</button>;
}

function Field({ label, children, wide }: { label: React.ReactNode; children: React.ReactNode; wide?: boolean }) {
  return (
    <label className={clsx("block", wide && "col-span-2 sm:col-span-3")}>
      <span className="mb-1 flex items-center gap-1.5 text-[13px] text-ink-3">{label}</span>
      {children}
    </label>
  );
}
