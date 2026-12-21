"use client";
import { useEffect, useState } from "react";

function Toggle({ id, label, hint, on, set }: { id: string; label: string; hint: string; on: boolean; set: (v: boolean) => void }) {
  return (
    <label htmlFor={id} className="flex min-h-12 cursor-pointer items-start gap-3 py-2">
      <input id={id} type="checkbox" className="peer sr-only" checked={on} onChange={(e) => set(e.target.checked)} />
      <span aria-hidden className="mt-0.5 h-6 w-10 flex-none rounded-full bg-line p-0.5 transition-colors peer-checked:bg-forest peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus [&>span]:peer-checked:translate-x-4">
        <span className="block h-5 w-5 rounded-full bg-surface shadow transition-transform" />
      </span>
      <span><span className="block font-medium">{label}</span><span className="block text-[14px] text-ink-3">{hint}</span></span>
    </label>
  );
}

/** Colours that follow the day are kept per device, so a shared office screen can stay plain. */
export function LookSettings() {
  const [sky, setSky] = useState(true);
  const [night, setNight] = useState(true);
  useEffect(() => { try { setSky(localStorage.getItem("niyyah.sky") !== "off"); setNight(localStorage.getItem("niyyah.night") !== "off"); } catch { /* private */ } }, []);
  const save = (k: string, v: boolean) => { try { localStorage.setItem(k, v ? "on" : "off"); } catch { /* private */ } window.dispatchEvent(new Event("niyyah:sky")); };
  return (
    <div className="divide-y divide-line-2">
      <Toggle id="sky" label="Colour follows the time of day" hint="Off keeps the daytime green all day." on={sky} set={(v) => { setSky(v); save("niyyah.sky", v); }} />
      <Toggle id="night" label="Night colours after Isha" hint="Off keeps a light screen at night too." on={night} set={(v) => { setNight(v); save("niyyah.night", v); }} />
    </div>
  );
}
