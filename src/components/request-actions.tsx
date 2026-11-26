"use client";
import { useTransition } from "react";
import { CheckCircle2, ListPlus, RotateCcw } from "lucide-react";
import { requestToTask, setRequestStatus } from "@/lib/actions";

export function RequestActions({ id, status, canTask }: { id: string; status: string; canTask: boolean }) {
  const [pending, start] = useTransition();
  return (
    <div className="space-y-2">
      {status !== "closed"
        ? <button disabled={pending} onClick={() => start(() => setRequestStatus(id, "closed"))} className="btn btn-primary w-full justify-center"><CheckCircle2 size={15} /> Close request</button>
        : <button disabled={pending} onClick={() => start(() => setRequestStatus(id, "open"))} className="btn btn-line w-full justify-center"><RotateCcw size={15} /> Reopen</button>}
      {canTask && <button disabled={pending} onClick={() => start(() => requestToTask(id))} className="btn btn-line w-full justify-center"><ListPlus size={15} /> Turn into a task</button>}
    </div>
  );
}
