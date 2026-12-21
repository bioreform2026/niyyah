"use client";

import Link from "next/link";
import { Fragment, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import clsx from "clsx";
import { ArrowUp, Check, Mic, RotateCcw, Square, X } from "lucide-react";
import { createTask, updateTask } from "@/lib/actions";
import { prettyDate, prettyTime } from "@/lib/quick";
import { AskMark, toast } from "./ui";
import { buzz } from "@/lib/native";

export function askNiyyah(prompt?: string) {
  window.dispatchEvent(new CustomEvent("niyyah:assistant", { detail: { prompt } }));
}

type Draft = { title: string; assigneeId: string; assigneeName: string; note?: string; dueDate?: string; dueTime?: string; priority: string; projectId?: string; projectName?: string; parentId?: string; parentTitle?: string };
type Change = { ref: string; taskId?: string; number?: number; title?: string; action: "complete" | "reschedule" | "reassign" | "priority"; dueDate?: string; dueTime?: string; priority?: string; assigneeId?: string; assigneeName?: string; error?: string };

const STARTERS = [
  "What's on my plate today?",
  "What's overdue across the team?",
  "Tomorrow: call TSK at 11, send Zepto samples, review the CFO file after asr",
  "How are our goals doing this quarter?",
];

type SpeechRec = { lang: string; interimResults: boolean; continuous: boolean; start: () => void; stop: () => void; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void; onend: () => void; onerror: () => void };

export function Assistant({ meName, today, faith, admin }: { meName: string; today: string; faith: boolean; admin: boolean }) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [listening, setListening] = useState(false);
  const rec = useRef<SpeechRec | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const { messages, sendMessage, status, stop, error, regenerate, setMessages } = useChat({
    transport: new DefaultChatTransport({ api: "/api/assistant" }),
  });
  const busy = status === "submitted" || status === "streaming";

  useEffect(() => {
    const on = (e: Event) => {
      setOpen(true);
      const p = (e as CustomEvent<{ prompt?: string }>).detail?.prompt;
      if (p) void sendMessage({ text: p });
      setTimeout(() => box.current?.focus(), 50);
    };
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.key === "a" && !e.metaKey && !e.ctrlKey && !el.closest("input,textarea,select,[contenteditable=true]")) { e.preventDefault(); setOpen(true); setTimeout(() => box.current?.focus(), 50); }
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("niyyah:assistant", on);
    window.addEventListener("keydown", key);
    return () => { window.removeEventListener("niyyah:assistant", on); window.removeEventListener("keydown", key); };
  }, [sendMessage]);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [messages, status]);

  const send = (text = input) => {
    const t = text.trim();
    if (!t || busy) return;
    setInput("");
    void sendMessage({ text: t });
  };

  const Speech = typeof window !== "undefined" ? ((window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec }).SpeechRecognition ?? (window as unknown as { webkitSpeechRecognition?: new () => SpeechRec }).webkitSpeechRecognition) : undefined;
  const listen = () => {
    if (!Speech) return;
    if (listening) { rec.current?.stop(); return; }
    const r = new Speech();
    r.lang = "en-IN"; r.interimResults = true; r.continuous = false;
    r.onresult = (e) => { setInput(Array.from(e.results).map((x) => x[0].transcript).join(" ")); };
    r.onend = () => setListening(false);
    r.onerror = () => setListening(false);
    rec.current = r; setListening(true); r.start();
  };

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[55] md:left-auto md:top-12 md:w-[420px]" role="dialog" aria-label="Ask Niyyah">
      <div className="absolute inset-0 bg-scrim md:hidden" onClick={() => setOpen(false)} />
      <div className="sheet-up absolute inset-x-0 bottom-0 flex h-[88dvh] flex-col rounded-t-xl bg-surface shadow-[var(--shadow-overlay)] md:inset-0 md:h-auto md:rounded-none md:border-l md:border-line">
        <header className="flex items-center gap-2.5 border-b border-line px-4 py-3">
          <span className="grid h-8 w-8 place-items-center rounded-md bg-ink text-on-forest"><AskMark size={18} /></span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold leading-tight">Ask Niyyah</p>
            <p className="text-[12px] text-ink-3">Ask about your work, or say what needs doing</p>
          </div>
          {messages.length > 0 && <button className="btn btn-quiet h-8 px-2 text-[13px]" onClick={() => setMessages([])}><RotateCcw size={14} /> New</button>}
          <button className="btn btn-quiet h-8 w-8 px-0" onClick={() => setOpen(false)} aria-label="Close"><X size={16} /></button>
        </header>

        <div className="flex-1 overflow-y-auto px-4 py-4" aria-live="polite">
          {!messages.length && (
            <div>
              <p className="mb-1 text-[20px] font-semibold leading-tight text-ink">{faith ? "Salaam" : "Hi"}, {meName.split(" ")[0]}.</p>
              <p className="mb-4 text-ink-2">Ask anything about tasks, goals or requests, or list a few things and I'll draft them as tasks for you to add.</p>
              <div className="space-y-2">
                {STARTERS.map((s) => (
                  <button key={s} onClick={() => send(s)} className="block w-full rounded-md border border-line px-3 py-2.5 text-left text-ink-2 hover:border-sage-line hover:bg-sage hover:text-ink">{s}</button>
                ))}
              </div>
            </div>
          )}
          <div className="space-y-4">
            {messages.map((m) => <Message key={m.id} m={m} today={today} />)}
            {status === "submitted" && <Thinking />}
            {error && <AiError message={error.message} admin={admin} onRetry={() => regenerate()} />}
          </div>
          <div ref={end} />
        </div>

        <form className="border-t border-line p-3 pb-[max(12px,env(safe-area-inset-bottom))]" onSubmit={(e) => { e.preventDefault(); send(); }}>
          <div className="flex items-end gap-2 rounded-lg border border-input bg-surface px-2 py-1.5 focus-within:border-forest focus-within:shadow-[0_0_0_1px_var(--color-forest)]">
            <textarea ref={box} value={input} onChange={(e) => setInput(e.target.value)} rows={1} aria-label="Message"
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }}
              placeholder={listening ? "Listening…" : "Ask, or list what needs doing"} className="bare-input max-h-40 min-h-8 flex-1 resize-none bg-transparent py-1 outline-none [field-sizing:content] placeholder:text-ink-3/70" />
            {Speech && (
              <button type="button" onClick={listen} className={clsx("grid h-8 w-8 flex-none place-items-center rounded-md", listening ? "bg-urgent-soft text-urgent" : "text-ink-3 hover:bg-line-2")} aria-label={listening ? "Stop listening" : "Speak"}>
                <Mic size={16} />
              </button>
            )}
            {busy
              ? <button type="button" onClick={() => stop()} className="grid h-8 w-8 flex-none place-items-center rounded-md bg-ink text-on-forest" aria-label="Stop"><Square size={12} fill="currentColor" /></button>
              : <button type="submit" disabled={!input.trim()} className="grid h-8 w-8 flex-none place-items-center rounded-md bg-forest text-on-forest disabled:bg-line-2 disabled:text-ink-3" aria-label="Send"><ArrowUp size={16} /></button>}
          </div>
          <p className="mt-1.5 text-center text-[12px] text-ink-3">Niyyah drafts; nothing changes until you tap Add or Apply.</p>
        </form>
      </div>
    </div>
  );
}

function Thinking() {
  return <div className="flex gap-1 px-1 py-2" aria-label="Thinking">{[0, 1, 2].map((i) => <span key={i} className="h-1.5 w-1.5 animate-bounce rounded-full bg-ink-3" style={{ animationDelay: `${i * 120}ms` }} />)}</div>;
}

const LOOKING: Record<string, string> = {
  list_tasks: "Looking at tasks", team_workload: "Checking the team's load", goals_progress: "Reading goal progress",
  requests: "Checking requests", search: "Searching", propose_tasks: "Drafting tasks", propose_changes: "Drafting changes",
};

function Message({ m, today }: { m: UIMessage; today: string }) {
  if (m.role === "user") {
    return <div className="ml-10 rounded-lg rounded-br-sm bg-sage px-3 py-2 text-ink">{m.parts.map((p, i) => (p.type === "text" ? <Fragment key={i}>{p.text}</Fragment> : null))}</div>;
  }
  return (
    <div className="space-y-2">
      {m.parts.map((p, i) => {
        if (p.type === "text") return p.text ? <Rich key={i} text={p.text} /> : null;
        if (!p.type.startsWith("tool-")) return null;
        const name = p.type.slice(5);
        const part = p as unknown as { state: string; output?: unknown; errorText?: string; toolCallId: string };
        if (part.state !== "output-available") {
          return part.state === "output-error"
            ? <p key={i} className="text-[13px] text-urgent">Couldn't finish that: {part.errorText}</p>
            : <p key={i} className="flex items-center gap-2 text-[13px] text-ink-3"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-forest" />{LOOKING[name] ?? "Working"}…</p>;
        }
        if (name === "propose_tasks") return <Drafts key={part.toolCallId} drafts={(part.output as { drafts: Draft[] }).drafts} today={today} />;
        if (name === "propose_changes") return <Changes key={part.toolCallId} changes={(part.output as { changes: Change[] }).changes} today={today} />;
        return null;
      })}
    </div>
  );
}

/** Light formatting: **bold**, "- " lists, and BR-123 / RQ-12 as links. */
function Rich({ text }: { text: string }) {
  const inline = (s: string, k: number) => s.split(/(\*\*[^*]+\*\*|\bBR-\d+\b|\bRQ-\d+\b)/g).map((x, j) => {
    if (/^\*\*.+\*\*$/.test(x)) return <b key={`${k}-${j}`} className="font-semibold">{x.slice(2, -2)}</b>;
    if (/^BR-\d+$/.test(x)) return <Link key={`${k}-${j}`} href={`/tasks/${x.slice(3)}`} className="font-medium text-forest hover:underline">{x}</Link>;
    if (/^RQ-\d+$/.test(x)) return <Link key={`${k}-${j}`} href={`/requests/${x.slice(3)}`} className="font-medium text-forest hover:underline">{x}</Link>;
    return <Fragment key={`${k}-${j}`}>{x}</Fragment>;
  });
  const lines = text.split("\n");
  const out: React.ReactNode[] = [];
  let list: React.ReactNode[] = [];
  const flush = () => { if (list.length) { out.push(<ul key={`l${out.length}`} className="my-1 list-disc space-y-0.5 pl-5">{list}</ul>); list = []; } };
  lines.forEach((l, i) => {
    const m = /^\s*(?:[-*•]|\d+\.)\s+(.*)$/.exec(l);
    if (m) list.push(<li key={i}>{inline(m[1], i)}</li>);
    else { flush(); if (l.trim()) out.push(<p key={i}>{inline(l, i)}</p>); }
  });
  flush();
  return <div className="space-y-1.5 leading-relaxed text-ink">{out}</div>;
}

function Drafts({ drafts, today }: { drafts: Draft[]; today: string }) {
  const router = useRouter();
  const [list, setList] = useState(drafts);
  const [added, setAdded] = useState<number[] | null>(null);
  const [pending, start] = useTransition();
  const addAll = () => start(async () => {
    try {
      const made: number[] = [];
      for (const d of list) {
        const r = await createTask({ title: d.title, assigneeId: d.assigneeId, dueDate: d.dueDate ?? null, dueTime: d.dueTime ?? null, priority: d.priority as "normal", projectId: d.projectId ?? null, parentId: d.parentId ?? null });
        made.push(r.number);
      }
      setAdded(made); buzz();
      toast({ text: `Added ${made.length} task${made.length === 1 ? "" : "s"}` });
      router.refresh();
    } catch (e) { toast({ text: e instanceof Error ? e.message : "Couldn't add those", tone: "error" }); }
  });
  if (!list.length) return null;
  return (
    <div className="overflow-hidden rounded-lg border border-line">
      <ul className="divide-y divide-line">
        {list.map((d, i) => (
          <li key={i} className="flex items-start gap-2.5 px-3 py-2.5">
            <span className={clsx("mt-0.5 grid h-4 w-4 flex-none place-items-center rounded-full border-2", added ? "border-success-bold bg-success-bold text-on-forest" : "border-ink-3/60")}>{added && <Check size={10} strokeWidth={3} />}</span>
            <div className="min-w-0 flex-1">
              {added ? <Link href={`/tasks/${added[i]}`} className="font-medium text-ink hover:underline">{d.title}</Link> : (
                <input className="w-full bg-transparent font-medium text-ink outline-none bare-input" value={d.title} aria-label="Task title"
                  onChange={(e) => setList((l) => l.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} />
              )}
              <p className="mt-0.5 flex flex-wrap gap-x-2 text-[12px] text-ink-3">
                <span>{d.assigneeName.split(" ")[0]}</span>
                {d.dueDate && <span>{prettyDate(d.dueDate, today)}{d.dueTime && `, ${prettyTime(d.dueTime)}`}</span>}
                {d.priority !== "normal" && <span className="capitalize">{d.priority}</span>}
                {d.projectName && <span>{d.projectName}</span>}
                {d.parentTitle && <span>in {d.parentTitle}</span>}
              </p>
              {d.note && <p className="mt-0.5 text-[12px] text-high">{d.note}; set to you for now.</p>}
            </div>
            {!added && <button className="btn btn-quiet h-6 w-6 flex-none px-0" onClick={() => setList((l) => l.filter((_, j) => j !== i))} aria-label={`Remove ${d.title}`}><X size={13} /></button>}
          </li>
        ))}
      </ul>
      {!added && (
        <div className="flex justify-end gap-2 bg-paper px-3 py-2">
          <button className="btn btn-primary" onClick={addAll} disabled={pending}>{pending ? "Adding…" : `Add ${list.length} task${list.length === 1 ? "" : "s"}`}</button>
        </div>
      )}
    </div>
  );
}

function Changes({ changes, today }: { changes: Change[]; today: string }) {
  const router = useRouter();
  const ok = changes.filter((c) => c.taskId && !c.error);
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  const describe = (c: Change) =>
    c.action === "complete" ? "Mark done"
      : c.action === "reschedule" ? `Move to ${c.dueDate ? prettyDate(c.dueDate, today) : "no date"}${c.dueTime ? `, ${prettyTime(c.dueTime)}` : ""}`
      : c.action === "reassign" ? `Give to ${c.assigneeName?.split(" ")[0] ?? "?"}`
      : `Set priority to ${c.priority}`;
  const apply = () => start(async () => {
    try {
      for (const c of ok) {
        if (c.action === "complete") await updateTask(c.taskId!, { status: "done" });
        if (c.action === "reschedule") await updateTask(c.taskId!, { dueDate: c.dueDate ?? null, ...(c.dueTime ? { dueTime: c.dueTime } : {}) });
        if (c.action === "reassign" && c.assigneeId) await updateTask(c.taskId!, { assigneeId: c.assigneeId });
        if (c.action === "priority" && c.priority) await updateTask(c.taskId!, { priority: c.priority as "normal" });
      }
      setDone(true); buzz(); toast({ text: `Updated ${ok.length} task${ok.length === 1 ? "" : "s"}` }); router.refresh();
    } catch (e) { toast({ text: e instanceof Error ? e.message : "Couldn't apply those", tone: "error" }); }
  });
  return (
    <div className="overflow-hidden rounded-lg border border-line">
      <ul className="divide-y divide-line">
        {changes.map((c, i) => (
          <li key={i} className="px-3 py-2.5">
            <p className="font-medium text-ink">{c.number ? <Link href={`/tasks/${c.number}`} className="hover:underline">{c.title}</Link> : c.ref}</p>
            <p className={clsx("text-[12px]", c.error ? "text-urgent" : done ? "text-success" : "text-ink-3")}>{c.error ?? `${done ? "Done: " : ""}${describe(c)}`}</p>
          </li>
        ))}
      </ul>
      {!done && ok.length > 0 && (
        <div className="flex justify-end bg-paper px-3 py-2">
          <button className="btn btn-primary" onClick={apply} disabled={pending}>{pending ? "Applying…" : `Apply ${ok.length} change${ok.length === 1 ? "" : "s"}`}</button>
        </div>
      )}
    </div>
  );
}

function AiError({ message, admin, onRetry }: { message: string; admin: boolean; onRetry: () => void }) {
  if (/NIYYAH_AI_BILLING/.test(message)) return (
    <div className="rounded-md border border-dawn/50 bg-dawn-soft px-3 py-2.5 text-[14px] text-warn-text">
      <p className="font-semibold">The assistant isn't switched on yet.</p>
      {admin
        ? <p className="mt-1">Vercel needs a card on file before it releases the free AI credit. Open Vercel, go to <b>AI Gateway</b>, and add a card. It should start working within a minute; usage for a team this size is a few dollars a month at most.</p>
        : <p className="mt-1">An admin needs to finish one setting in Vercel. Everything else in Niyyah works as usual.</p>}
    </div>
  );
  return (
    <div className="rounded-md bg-urgent-soft px-3 py-2 text-[14px] text-urgent">
      {/429|NIYYAH_AI_BUSY/.test(message) ? "You've asked a lot this hour. Try again shortly." : "The assistant couldn't answer just now."}
      <button className="ml-2 font-semibold underline" onClick={onRetry}>Try again</button>
    </div>
  );
}
