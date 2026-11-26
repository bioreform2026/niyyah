"use client";

import { useRef, useState, useTransition } from "react";
import { addComment } from "@/lib/actions";
import { Avatar } from "./ui";

type C = { id: string; body: string; createdAt: string; author?: { name: string; color: string } | null };

export function Thread({ parentType, parentId, items, me, placeholder }: {
  parentType: "task" | "request"; parentId: string; items: C[]; me: { name: string; color: string }; placeholder?: string;
}) {
  const [text, setText] = useState("");
  const [pending, start] = useTransition();
  const ref = useRef<HTMLTextAreaElement>(null);
  const send = () => {
    if (!text.trim()) return;
    const body = text;
    start(async () => { await addComment(parentType, parentId, body); setText(""); ref.current?.focus(); });
  };
  return (
    <section aria-label="Activity">
      <h2 className="mb-3 text-[15px] font-semibold">Conversation</h2>
      <ol className="space-y-4">
        {items.map((c) => (
          <li key={c.id} className="flex gap-3">
            <Avatar user={c.author} size={28} />
            <div className="min-w-0 flex-1">
              <p className="text-[13px]"><b className="font-semibold">{c.author?.name}</b> <time className="ml-1 text-ink-3" dateTime={c.createdAt}>{new Date(c.createdAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</time></p>
              <p className="mt-0.5 whitespace-pre-wrap text-ink">{c.body}</p>
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-4 flex gap-3">
        <Avatar user={me} size={28} />
        <div className="flex-1">
          <textarea ref={ref} value={text} onChange={(e) => setText(e.target.value)} rows={3} className="field resize-y" placeholder={placeholder ?? "Write a reply"}
            onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send(); } }} aria-label="Reply" />
          <div className="mt-2 flex items-center justify-end gap-3">
            <span className="text-xs text-ink-3"><kbd>⌘↵</kbd> to send</span>
            <button className="btn btn-primary" onClick={send} disabled={pending || !text.trim()}>{pending ? "Sending…" : "Send reply"}</button>
          </div>
        </div>
      </div>
    </section>
  );
}
