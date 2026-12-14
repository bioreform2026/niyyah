"use client";

import { useEffect } from "react";
import { syncReminders } from "@/lib/native";
import { toast } from "./ui";

/** Keeps reminders scheduled: on open, on return to the app or tab, and shortly after any change. */
export function NativeBridge() {
  useEffect(() => {
    const fallback = (n: { title: string; body: string; url: string }) => toast({ text: `${n.title} · ${n.body}`, href: n.url });
    void syncReminders(fallback);
    let t: number | undefined;
    const soon = () => { clearTimeout(t); t = window.setTimeout(() => void syncReminders(fallback), 1500); };
    const onVis = () => document.visibilityState === "visible" && soon();
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("niyyah:toast", soon); // every save shows a toast, so this follows every change
    const every = window.setInterval(() => void syncReminders(fallback), 15 * 60_000);
    return () => { document.removeEventListener("visibilitychange", onVis); window.removeEventListener("niyyah:toast", soon); clearInterval(every); clearTimeout(t); };
  }, []);
  return null;
}
