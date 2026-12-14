"use client";

import { useEffect, useState, useTransition } from "react";
import { Download, Smartphone } from "lucide-react";
import { appBuild, bubble, isApp } from "@/lib/native";
import { toast } from "./ui";

/** Settings: the bubble switch inside the Android app; how to get the app everywhere else. */
export function PhoneApp() {
  const [inApp, setInApp] = useState<boolean | null>(null);
  const [st, setSt] = useState({ canDraw: false, running: false });
  const [build, setBuild] = useState<number | null>(null);
  const [, start] = useTransition();
  const refresh = () => bubble.available() && bubble.status().then(setSt).catch(() => {});
  useEffect(() => {
    setInApp(isApp());
    void appBuild().then(setBuild);
    refresh();
    const on = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, []);
  if (inApp === null) return null;

  if (!inApp) return (
    <div className="flex items-start gap-3">
      <Smartphone size={20} className="mt-0.5 flex-none text-ink-3" />
      <p className="text-ink-2">The Android app reminds you at each task's time even when it's closed, adds a quick button you can keep over other apps, and opens straight to new task or Ask Niyyah from the icon. Ask your admin for the latest APK.</p>
    </div>
  );

  const toggle = () => start(async () => {
    if (st.running) { await bubble.stop(); toast({ text: "Bubble hidden" }); }
    else if (!st.canDraw) { await bubble.requestPermission(); toast({ text: "Turn on “Allow display over other apps”, then come back and switch the bubble on" }); }
    else { await bubble.start(); toast({ text: "Bubble on. Tap it to add a task, hold it to ask Niyyah." }); }
    setTimeout(refresh, 400);
  });
  return (
    <div className="space-y-3">
      <label className="flex items-start gap-3">
        <input type="checkbox" className="mt-1 accent-forest" checked={st.running} onChange={toggle} />
        <span>
          <span className="block font-medium text-ink">Show the Niyyah bubble over other apps</span>
          <span className="block text-[13px] text-ink-3">A small round button on top of WhatsApp, Gmail or anything else. Tap it to add a task, hold it to ask Niyyah, drag it out of the way.{!st.canDraw && " Android will ask you to allow it once."}</span>
        </span>
      </label>
      {build && <p className="text-[12px] text-ink-3">App build {build}. Screens and features update by themselves; only the phone parts ever need a new install.</p>}
    </div>
  );
}

/** A quiet banner in the app when a newer APK exists. */
export function AppUpdate() {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!isApp()) return;
    (async () => {
      const [b, r] = await Promise.all([appBuild(), fetch("/api/app").then((x) => x.json() as Promise<{ latest: number | null; url: string | null }>).catch(() => null)]);
      if (b && r?.latest && r.url && b < r.latest && sessionStorage.getItem("niyyah.update") !== String(r.latest)) setUrl(r.url);
    })();
  }, []);
  if (!url) return null;
  return (
    <div className="flex items-center gap-3 border-b border-[#8FD1B7] bg-[#E1F3EC] px-4 py-2 text-[13px] text-[#0A6B52]">
      <Download size={15} className="flex-none" />
      <span className="flex-1">A new version of the Niyyah app is ready.</span>
      <a href={url} className="font-semibold underline">Update</a>
      <button className="text-ink-3" onClick={() => { sessionStorage.setItem("niyyah.update", "x"); setUrl(null); }}>Later</button>
    </div>
  );
}
