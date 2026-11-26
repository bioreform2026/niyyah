"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { markAllRead, markRead } from "@/lib/actions";

export function MarkAll() {
  const [p, start] = useTransition();
  return <button className="btn btn-line" disabled={p} onClick={() => start(() => markAllRead())}>Mark all as read</button>;
}

export function NotifLink({ id, href, unread, children }: { id: string; href: string; unread: boolean; children: React.ReactNode }) {
  const router = useRouter();
  const [, start] = useTransition();
  return (
    <a href={href} onClick={(e) => { e.preventDefault(); start(async () => { if (unread) await markRead(id); router.push(href); }); }}
      className="flex items-center gap-3 border-b border-line-2 px-4 py-3 last:border-0 hover:bg-line-2/60">{children}</a>
  );
}
