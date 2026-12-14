"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { clearNotifications, markAllRead, markRead } from "@/lib/actions";

export function MarkAll() {
  const [p, start] = useTransition();
  return <button className="btn btn-line" disabled={p} onClick={() => start(() => markAllRead())}>Mark all as read</button>;
}

export function ClearRead() {
  const [p, start] = useTransition();
  return <button className="btn btn-quiet" disabled={p} onClick={() => start(() => clearNotifications())}>Clear read</button>;
}

export function NotifLink({ id, href, unread, children }: { id: string; href: string; unread: boolean; children: React.ReactNode }) {
  const router = useRouter();
  const [, start] = useTransition();
  return (
    <div className="group flex items-center border-b border-line-2 last:border-0 hover:bg-line-2/60">
      <a href={href} onClick={(e) => { e.preventDefault(); start(async () => { if (unread) await markRead(id); router.push(href); }); }}
        className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3">{children}</a>
      <button className="btn btn-quiet mr-2 h-7 w-7 flex-none px-0 md:opacity-0 md:group-hover:opacity-100 md:focus:opacity-100" aria-label="Dismiss" onClick={() => start(() => clearNotifications(id))}><X size={14} /></button>
    </div>
  );
}
