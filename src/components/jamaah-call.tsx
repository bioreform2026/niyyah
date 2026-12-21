"use client";
import { useState, useTransition } from "react";
import { Users } from "lucide-react";
import { callJamaah } from "@/lib/actions";
import { Modal, ModalHead, toast } from "./ui";

/** One tap to gather people for salah at the office or the factory. */
export function JamaahCall({ prayer, time }: { prayer: string; time: string }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ prayer, time, place: "" });
  const [pending, start] = useTransition();
  return (
    <>
      <button className="btn btn-line mt-4 w-full" onClick={() => { setF({ prayer, time, place: "" }); setOpen(true); }}><Users size={17} /> Call jamaah for {prayer}</button>
      <Modal open={open} onClose={() => setOpen(false)} label="Call jamaah" width={460}>
        <ModalHead title="Call jamaah" onClose={() => setOpen(false)} />
        <div className="space-y-4 px-6 py-3">
          <p className="text-ink-2">Everyone at your site with salah turned on gets a ping on their phone and in their inbox.</p>
          <div className="grid grid-cols-2 gap-3">
            <label className="block"><span className="mb-1.5 block font-semibold">Prayer</span>
              <select className="field" value={f.prayer} onChange={(e) => setF({ ...f, prayer: e.target.value })}>{["Fajr", "Dhuhr", "Jumu'ah", "Asr", "Maghrib", "Isha"].map((p) => <option key={p}>{p}</option>)}</select></label>
            <label className="block"><span className="mb-1.5 block font-semibold">At</span><input className="field" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} /></label>
          </div>
          <label className="block"><span className="mb-1.5 block font-semibold">Where <span className="font-normal text-ink-3">(optional)</span></span><input className="field" value={f.place} onChange={(e) => setF({ ...f, place: e.target.value })} placeholder="Prayer room, ground floor" /></label>
        </div>
        <div className="flex justify-end gap-2 px-6 pb-6 pt-3">
          <button className="btn btn-quiet" onClick={() => setOpen(false)}>Cancel</button>
          <button className="btn btn-primary" disabled={pending} onClick={() => start(async () => {
            try { const r = await callJamaah(f); toast({ text: r.sent ? `Called. ${r.sent} ${r.sent === 1 ? "person" : "people"} notified` : "Called. Nobody else at your site has salah turned on yet" }); setOpen(false); }
            catch (e) { toast({ text: (e as Error).message, tone: "error" }); }
          })}>{pending ? "Calling…" : "Send the call"}</button>
        </div>
      </Modal>
    </>
  );
}
