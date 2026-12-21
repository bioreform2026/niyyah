"use client";

import { useState, useTransition } from "react";
import { MoonStar, Sunset } from "lucide-react";
import { Modal, ModalHead } from "./ui";
import { UMAR } from "@/lib/faith";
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
    <section className="rounded-[16px] bg-ink p-5 text-paper">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 flex-none place-items-center rounded-full bg-paper/10">{faith ? <MoonStar size={18} /> : <Sunset size={18} />}</span>
        <div className="min-w-0 flex-1 [&_.text-ink-2]:text-paper/75">
          <h2 className="text-[17px] font-semibold">{name}{faith && <span className="ml-2 font-arabic text-[18px] font-normal opacity-70" lang="ar">مُحَاسَبَة</span>}</h2>
          {closed ? (
            <p className="text-ink-2">Day closed. {stats.done} done{stats.salah !== null && <>, {stats.salah}/5 salah</>}.{streak > 1 && <> {streak} days closed in a row.</>}</p>
          ) : (
            <p className="text-ink-2">Two minutes to look back before you rest.{streak > 0 && <> You've closed {streak} day{streak === 1 ? "" : "s"} in a row.</>}</p>
          )}
        </div>
      </div>
      <button className={closed ? "btn mt-4 w-full justify-center bg-paper/10 text-paper hover:bg-paper/20" : "btn mt-4 w-full justify-center bg-paper text-ink hover:bg-paper/90"} onClick={() => setOpen(true)}>
        {closed ? "Edit reflection" : faith ? "Start Muhasabah" : "Close the day"}
      </button>

      <Modal open={open} onClose={() => setOpen(false)} label={name} width={520}>
        <ModalHead title={name} onClose={() => setOpen(false)} />
        <div className="space-y-4 px-6 py-3">
          {faith && (
            <figure className="rounded-[14px] bg-surface-2 px-4 py-4">
              <p className="font-arabic text-[20px] leading-9" lang="ar" dir="rtl">{UMAR.ar}</p>
              <blockquote className="mt-1 text-[15px] leading-[22px]">{UMAR.en}</blockquote>
              <figcaption className="mt-1.5 text-[13px] text-ink-3">{UMAR.ref}. Look back the same way: what went well was His; what fell short is yours to fix.</figcaption>
            </figure>
          )}
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-[12px] bg-success-soft py-3"><p className="text-[22px] font-semibold text-success">{stats.done}</p><p className="text-[13px] text-ink-2">done today</p></div>
            <div className="rounded-[12px] bg-surface-2 py-3"><p className="text-[22px] font-semibold">{stats.open}</p><p className="text-[13px] text-ink-2">carry to tomorrow</p></div>
            {stats.salah !== null
              ? <div className="rounded-[12px] bg-dawn-soft py-3"><p className="text-[22px] font-semibold text-warn-text">{stats.salah}/5</p><p className="text-[13px] text-ink-2">salah logged</p></div>
              : <div className="rounded-[12px] bg-surface-2 py-3"><p className="text-[22px] font-semibold">{streak}</p><p className="text-[13px] text-ink-2">day streak</p></div>}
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
        <div className="flex justify-end gap-2 px-6 pb-5 pt-3">
          <button className="btn btn-quiet" onClick={() => setOpen(false)}>Cancel</button>
          <button className="btn btn-primary" disabled={pending} onClick={() => start(async () => { await closeDay(f); setOpen(false); })}>
            {pending ? "Saving…" : closed ? "Save reflection" : "Close the day"}
          </button>
        </div>
      </Modal>
    </section>
  );
}
