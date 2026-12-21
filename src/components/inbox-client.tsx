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
    <div className="group -mx-2 flex items-center rounded-[10px] border-b border-line-2 hover:bg-surface-2">
      <a href={href} onClick={(e) => { e.preventDefault(); start(async () => { if (unread) await markRead(id); router.push(href); }); }}
        className="flex min-h-16 min-w-0 flex-1 items-center gap-3.5 px-2 py-3">{children}</a>
      <button className="btn btn-quiet mr-1 h-9 w-9 flex-none px-0 can-hover:opacity-0 group-hover:opacity-100 md:focus:opacity-100" aria-label="Dismiss" onClick={() => start(() => clearNotifications(id))}><X size={14} /></button>
    </div>
  );
}
