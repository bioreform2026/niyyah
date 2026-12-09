"use client";
import { useState, useTransition } from "react";
import { DatabaseBackup, RotateCcw } from "lucide-react";
import { backupNow, restoreAttachment } from "@/lib/actions";

export function BackupNow() {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok?: boolean; text: string } | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button className="btn btn-line" disabled={pending} onClick={() => start(async () => {
        const r = await backupNow();
        setMsg(r.error ? { text: r.error } : { ok: true, text: "Backup saved." });
      })}><DatabaseBackup size={15} /> {pending ? "Backing up…" : "Back up now"}</button>
      {msg && <span role="status" className={msg.ok ? "text-success" : "text-urgent"}>{msg.text}</span>}
    </div>
  );
}

export function RestoreFile({ id }: { id: string }) {
  const [pending, start] = useTransition();
  return <button className="btn btn-line h-7 text-[13px]" disabled={pending} onClick={() => start(() => restoreAttachment(id))}><RotateCcw size={13} /> Restore</button>;
}
