"use client";
import { useState } from "react";
import clsx from "clsx";
import { Avatar } from "./ui";

type H = { id: string; at: string; who?: { name: string; color: string }; text: string };

/** Confluence/Jira-style activity: comments and change history in tabs. */
export function ActivityTabs({ comments, history, commentCount }: { comments: React.ReactNode; history: H[]; commentCount: number }) {
  const [tab, setTab] = useState<"comments" | "history">("comments");
  return (
    <section aria-label="Activity">
      <div className="mb-4 flex gap-4 border-b-2 border-line" role="tablist">
        {([["comments", `Comments${commentCount ? ` ${commentCount}` : ""}`], ["history", "History"]] as const).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={clsx("-mb-0.5 border-b-2 pb-2 font-medium", tab === k ? "border-forest text-forest" : "border-transparent text-ink-2 hover:text-ink")}>{l}</button>
        ))}
      </div>
      {tab === "comments" ? <div className="[&>section>h2]:hidden">{comments}</div> : (
        history.length ? (
          <ol className="space-y-3">
            {history.map((h) => (
              <li key={h.id} className="flex gap-3">
                <Avatar user={h.who} size={24} />
                <p className="min-w-0 flex-1"><b className="font-semibold">{h.who?.name ?? "Someone"}</b> {h.text} <time className="ml-1 text-[13px] text-ink-3" dateTime={h.at}>{new Date(h.at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</time></p>
              </li>
            ))}
          </ol>
        ) : <p className="text-ink-3">Changes to this task will be listed here.</p>
      )}
    </section>
  );
}
