"use client";

import { useEffect } from "react";
import { syncReminders } from "@/lib/native";
import { compose, toast } from "./ui";
import { askNiyyah } from "./assistant";

/** Opens the composer or the assistant from a link like /?compose=task or /?ask=1. */
export function handleDeepLink(href: string) {
  let u: URL;
  try { u = new URL(href, location.origin); } catch { return; }
  if (u.origin !== location.origin) return;
  const c = u.searchParams.get("compose");
  const ask = u.searchParams.has("ask");
  if (!c && !ask) return;
  if (location.pathname !== u.pathname) history.replaceState(null, "", u.pathname);
  setTimeout(() => {
    if (c === "task") compose({ kind: "task" });
    else if (c === "update") compose({ kind: "request", defaults: { reqType: "update" } });
    else if (ask) askNiyyah();
  }, 60);
  // drop the query so a refresh doesn't open it again
  const clean = new URL(location.href); clean.searchParams.delete("compose"); clean.searchParams.delete("ask");
  history.replaceState(null, "", clean.pathname + clean.search + clean.hash);
}

/** Keeps reminders scheduled: on open, on return to the app or tab, and shortly after any change. */
export function NativeBridge() {
  useEffect(() => {
    const fallback = (n: { title: string; body: string; url: string }) => toast({ text: `${n.title} · ${n.body}`, href: n.url });
    void syncReminders(fallback);
    handleDeepLink(location.href);
    const onLink = (e: Event) => handleDeepLink((e as CustomEvent<string>).detail);
    window.addEventListener("niyyah:link", onLink);
    let t: number | undefined;
    const soon = () => { clearTimeout(t); t = window.setTimeout(() => void syncReminders(fallback), 1500); };
    const onVis = () => document.visibilityState === "visible" && soon();
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("niyyah:toast", soon); // every save shows a toast, so this follows every change
    const every = window.setInterval(() => void syncReminders(fallback), 15 * 60_000);
    return () => { window.removeEventListener("niyyah:link", onLink); document.removeEventListener("visibilitychange", onVis); window.removeEventListener("niyyah:toast", soon); clearInterval(every); clearTimeout(t); };
  }, []);
  return null;
}
