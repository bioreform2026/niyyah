"use client";

import { useState, useTransition } from "react";
import { MoonStar, Sunset } from "lucide-react";
import { Modal, ModalHead } from "./ui";
import { closeDay } from "@/lib/actions";

export function CloseDay({ faith, closed, stats, streak }: {
  faith: boolean;
  closed: { wentWell: string | null; improve: string | null; gratitude: string | null } | null;
  stats: { done: number; open: number; salah: number | null };
  streak: number;
}) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ wentWell: closed?.wentWell ?? "", improve: closed?.improve ?? "", gratitude: closed?.gratitude ?? "" });
  const [pending, start] = useTransition();
  const name = faith ? "Muhasabah" : "Close the day";

  return (
    <section className="rounded-lg border border-line bg-surface p-4">
      <div className="flex items-start gap-3">
        <span className="grid h-9 w-9 flex-none place-items-center rounded-md bg-[#232D4F] text-[#E9EEF7]">{faith ? <MoonStar size={17} /> : <Sunset size={17} />}</span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] font-semibold">{name}</h2>
          {closed ? (
            <p className="text-ink-2">Day closed. {stats.done} done{stats.salah !== null && <>, {stats.salah}/5 salah</>}.{streak > 1 && <> {streak} days closed in a row.</>}</p>
          ) : (
            <p className="text-ink-2">Two minutes to look back before you rest.{streak > 0 && <> You've closed {streak} day{streak === 1 ? "" : "s"} in a row.</>}</p>
          )}
        </div>
      </div>
      <button className={closed ? "btn btn-line mt-3 w-full justify-center" : "btn btn-primary mt-3 w-full justify-center"} onClick={() => setOpen(true)}>
        {closed ? "Edit reflection" : faith ? "Start Muhasabah" : "Close the day"}
      </button>

      <Modal open={open} onClose={() => setOpen(false)} label={name} width={520}>
        <ModalHead title={name} onClose={() => setOpen(false)} />
        <div className="space-y-4 px-5 py-4">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-md bg-sage py-2"><p className="font-display text-xl font-semibold text-forest">{stats.done}</p><p className="text-xs text-ink-2">done today</p></div>
            <div className="rounded-md bg-line-2 py-2"><p className="font-display text-xl font-semibold">{stats.open}</p><p className="text-xs text-ink-2">carry to tomorrow</p></div>
            {stats.salah !== null
              ? <div className="rounded-md bg-dawn-soft py-2"><p className="font-display text-xl font-semibold text-[#7A5518]">{stats.salah}/5</p><p className="text-xs text-ink-2">salah logged</p></div>
              : <div className="rounded-md bg-line-2 py-2"><p className="font-display text-xl font-semibold">{streak}</p><p className="text-xs text-ink-2">day streak</p></div>}
          </div>
          {([
            ["wentWell", "What went well today?", "Closed the Ownly quote; factory trial ran clean"],
            ["improve", "What will you do better tomorrow?", "Start the investor deck before Dhuhr"],
            ["gratitude", faith ? "Alhamdulillah for…" : "One thing you're grateful for", "A good call with the RAKEZ team"],
          ] as const).map(([k, label, ph]) => (
            <label key={k} className="block">
              <span className="mb-1 block font-medium">{label}</span>
              <textarea rows={2} className="field resize-none" placeholder={ph} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
            </label>
          ))}
        </div>
        <div className="flex justify-end gap-2 border-t border-line-2 px-5 py-3">
          <button className="btn btn-quiet" onClick={() => setOpen(false)}>Cancel</button>
          <button className="btn btn-primary" disabled={pending} onClick={() => start(async () => { await closeDay(f); setOpen(false); })}>
            {pending ? "Saving…" : closed ? "Save reflection" : "Close the day"}
          </button>
        </div>
      </Modal>
    </section>
  );
}
