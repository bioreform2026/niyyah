"use client";

import { useLayoutEffect, useMemo, useRef, useState, useTransition } from "react";
import clsx from "clsx";
import { addComment, deleteComment, editComment } from "@/lib/actions";
import { Avatar } from "./ui";

type C = { id: string; body: string; createdAt: string; author?: { name: string; color: string } | null; mine?: boolean; canDelete?: boolean };
type P = { id: string; name: string; color: string };

/** Render @mentions as highlighted names. */
function Body({ text }: { text: string }) {
  const parts = text.split(/((?:^|\s)@[\p{L}][\p{L}.]*)/u);
  return <>{parts.map((p, i) => (/@[\p{L}]/u.test(p) && i % 2 === 1
    ? <span key={i}>{p.startsWith(" ") || p.startsWith("\n") ? p[0] : ""}<b className="rounded bg-sage px-0.5 font-medium text-forest">{p.trim()}</b></span>
    : <span key={i}>{p}</span>))}</>;
}

export function Thread({ parentType, parentId, items, me, team = [], placeholder }: {
  parentType: "task" | "request" | "page"; parentId: string; items: C[]; me: { name: string; color: string }; team?: P[]; placeholder?: string;
}) {
  const [text, setText] = useState("");
  const [caret, setCaret] = useState(0);
  const [pick, setPick] = useState(0);
  const [pending, start] = useTransition();
  const ref = useRef<HTMLTextAreaElement>(null);
  const nextCaret = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (nextCaret.current === null || !ref.current) return;
    ref.current.focus();
    ref.current.setSelectionRange(nextCaret.current, nextCaret.current);
    nextCaret.current = null;
  }, [text]);

  /** The part of someone's name nobody else on the team shares, e.g. "Azhar" rather than "Mohammed". */
  const handle = (u: P) => {
    const parts = u.name.split(/\s+/);
    const others = team.filter((o) => o.id !== u.id).flatMap((o) => o.name.toLowerCase().split(/\s+/));
    const typed = parts.find((p) => query && p.toLowerCase().startsWith(query) && !others.includes(p.toLowerCase()));
    return typed ?? parts.find((p) => !others.includes(p.toLowerCase())) ?? parts[0];
  };

  const query = useMemo(() => {
    const m = text.slice(0, caret).match(/(?:^|\s)@([\p{L}]*)$/u);
    return m ? m[1].toLowerCase() : null;
  }, [text, caret]);
  const matches = query === null ? [] : team.filter((u) => u.name.toLowerCase().split(/\s+/).some((p) => p.startsWith(query))).slice(0, 5);

  const insert = (u: P) => {
    const before = text.slice(0, caret).replace(/@([\p{L}]*)$/u, `@${handle(u)} `);
    nextCaret.current = before.length;
    setCaret(before.length);
    setText(before + text.slice(caret));
  };

  const send = () => {
    if (!text.trim()) return;
    const body = text;
    start(async () => { await addComment(parentType, parentId, body); setText(""); ref.current?.focus(); });
  };

  return (
    <section aria-label="Activity">
      <h2 className="mb-4 text-[19px] font-semibold tracking-[-0.02em]">Conversation</h2>
      <ol className="space-y-4">
        {items.map((c) => <Comment key={c.id} c={c} />)}
      </ol>
      <div className="mt-4 flex gap-3">
        <Avatar user={me} size={28} />
        <div className="relative flex-1">
          <textarea ref={ref} value={text} rows={3} className="field resize-y" placeholder={placeholder ?? "Write a reply. Type @ to bring someone in."} aria-label="Reply"
            onChange={(e) => { setText(e.target.value); setCaret(e.target.selectionStart); setPick(0); }}
            onSelect={(e) => setCaret((e.target as HTMLTextAreaElement).selectionStart)}
            onKeyDown={(e) => {
              if (matches.length) {
                if (e.key === "ArrowDown") { e.preventDefault(); setPick((p) => (p + 1) % matches.length); return; }
                if (e.key === "ArrowUp") { e.preventDefault(); setPick((p) => (p - 1 + matches.length) % matches.length); return; }
                if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); insert(matches[pick]); return; }
              }
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send(); }
            }} />
          {matches.length > 0 && (
            <ul role="listbox" aria-label="Mention someone" className="sheet absolute left-0 top-full z-20 mt-1 w-60 rounded-md border border-line bg-surface p-1 shadow-xl">
              {matches.map((u, i) => (
                <li key={u.id} role="option" aria-selected={i === pick}>
                  <button onMouseDown={(e) => { e.preventDefault(); insert(u); }} className={clsx("flex w-full items-center gap-2 rounded px-2 py-1.5 text-left", i === pick ? "bg-sage" : "hover:bg-line-2")}>
                    <Avatar user={u} size={20} />{u.name}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-2 flex items-center justify-end gap-3">
            <span className="text-[13px] text-ink-3"><kbd>⌘↵</kbd> to send</span>
            <button className="btn btn-primary" onClick={send} disabled={pending || !text.trim()}>{pending ? "Sending…" : "Send reply"}</button>
          </div>
        </div>
      </div>
    </section>
  );
}

function Comment({ c }: { c: C }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(c.body);
  const [gone, setGone] = useState(false);
  const [pending, start] = useTransition();
  if (gone) return null;
  return (
    <li className="group flex gap-3">
      <Avatar user={c.author} size={28} />
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 text-[13px]">
          <b className="font-semibold">{c.author?.name}</b>
          <time className="text-ink-3" dateTime={c.createdAt}>{new Date(c.createdAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</time>
          {!editing && (c.mine || c.canDelete) && (
            <span className="ml-auto flex gap-1 can-hover:opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100 max-md:opacity-100">
              {c.mine && <button className="text-[13px] text-ink-3 hover:text-ink" onClick={() => { setText(c.body); setEditing(true); }}>Edit</button>}
              {c.canDelete && <button className="text-[13px] text-ink-3 hover:text-urgent" onClick={() => confirm("Delete this comment?") && start(async () => { setGone(true); await deleteComment(c.id); })}>Delete</button>}
            </span>
          )}
        </p>
        {editing ? (
          <div className="mt-1">
            <textarea autoFocus rows={3} className="field resize-y" value={text} onChange={(e) => setText(e.target.value)} aria-label="Edit comment"
              onKeyDown={(e) => { if (e.key === "Escape") setEditing(false); if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); start(async () => { await editComment(c.id, text); setEditing(false); }); } }} />
            <div className="mt-1.5 flex justify-end gap-2">
              <button className="btn btn-quiet h-7 text-[13px]" onClick={() => setEditing(false)}>Cancel</button>
              <button className="btn btn-primary h-7 text-[13px]" disabled={pending || !text.trim()} onClick={() => start(async () => { await editComment(c.id, text); setEditing(false); })}>{pending ? "Saving…" : "Save"}</button>
            </div>
          </div>
        ) : <p className="mt-0.5 whitespace-pre-wrap text-ink"><Body text={c.body} /></p>}
      </div>
    </li>
  );
}
