"use client";

import { useTransition } from "react";
import { RotateCcw, Trash2 } from "lucide-react";
import { archivePage, deletePageForever, updateProject } from "@/lib/actions";
import { toast } from "./ui";

export function RestorePage({ id, canDelete }: { id: string; canDelete: boolean }) {
  const [p, start] = useTransition();
  return (
    <span className="flex gap-1">
      <button className="btn btn-quiet h-7 px-2 text-[13px]" disabled={p} onClick={() => start(async () => { await archivePage(id, false); toast({ text: "Page restored" }); })}><RotateCcw size={13} /> Restore</button>
      {canDelete && <button className="btn btn-quiet h-7 px-2 text-[13px] hover:text-urgent" disabled={p}
        onClick={() => confirm("Delete this page for good, with its history and comments? This can't be undone.") && start(async () => { await deletePageForever(id); toast({ text: "Page deleted" }); })}><Trash2 size={13} /> Delete</button>}
    </span>
  );
}

export function RestoreProject({ id }: { id: string }) {
  const [p, start] = useTransition();
  return <button className="btn btn-quiet h-7 px-2 text-[13px]" disabled={p} onClick={() => start(async () => { await updateProject(id, { archived: false }); toast({ text: "Project restored" }); })}><RotateCcw size={13} /> Restore</button>;
}
