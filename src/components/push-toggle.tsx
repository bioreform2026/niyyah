"use client";

import { useEffect, useState, useTransition } from "react";
import { Bell, BellOff, Share } from "lucide-react";
import { removePushSubscription, savePushSubscription, sendTestPush } from "@/lib/actions";
import { isApp } from "@/lib/native";

type State = "loading" | "unsupported" | "ios-install" | "denied" | "off" | "on" | "app";
const KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

function keyBytes(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export function usePush() {
  const [state, setState] = useState<State>("loading");
  useEffect(() => {
    (async () => {
      if (isApp()) { setState("app"); return; }
      const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
      const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone;
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !KEY) { setState(ios && !standalone ? "ios-install" : "unsupported"); return; }
      const reg = await navigator.serviceWorker.register("/sw.js");
      if (Notification.permission === "denied") { setState("denied"); return; }
      const sub = await reg.pushManager.getSubscription();
      if (sub) await savePushSubscription(sub.toJSON(), navigator.userAgent).catch(() => {});
      setState(sub ? "on" : "off");
    })().catch(() => setState("unsupported"));
  }, []);

  const [error, setError] = useState<string | null>(null);
  const enable = async () => {
    setError(null);
    try { await turnOn(); } catch { setError("Couldn't turn on notifications. Check your connection and try again."); }
  };
  const turnOn = async () => {
    const perm = await Notification.requestPermission();
    if (perm !== "granted") { setState(perm === "denied" ? "denied" : "off"); return; }
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(KEY) });
    await savePushSubscription(sub.toJSON(), navigator.userAgent);
    setState("on");
  };
  const disable = async () => {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) { await removePushSubscription(sub.endpoint); await sub.unsubscribe(); }
    setState("off");
  };
  return { state, enable, disable, error };
}

/** Full control for Settings. */
export function PushSettings() {
  const { state, enable, disable, error } = usePush();
  const [pending, start] = useTransition();
  const [sent, setSent] = useState(false);
  return (
    <div>
      {error && <p className="mb-2 text-urgent" role="alert">{error}</p>}
      {state === "on" && (
        <div className="flex flex-wrap items-center gap-2">
          <p className="flex-1 text-forest"><Bell size={15} className="mr-1.5 inline" />On for this device.</p>
          <button className="btn btn-line" disabled={pending} onClick={() => start(async () => { await sendTestPush(); setSent(true); })}>{sent ? "Test sent" : "Send a test"}</button>
          <button className="btn btn-quiet" disabled={pending} onClick={() => start(disable)}><BellOff size={15} /> Turn off</button>
        </div>
      )}
      {state === "off" && <button className="btn btn-primary" disabled={pending} onClick={() => start(enable)}><Bell size={15} /> Turn on notifications</button>}
      {state === "denied" && <p className="text-ink-2">Notifications are blocked for this site. Allow them in your browser's site settings, then reload.</p>}
      {state === "ios-install" && <IosHint />}
      {state === "app" && <p className="flex items-center gap-1.5 text-forest"><Bell size={15} />The Niyyah app reminds you on this phone, even when it's closed.</p>}
      {state === "unsupported" && <p className="text-ink-2">This browser can't receive notifications. Try Chrome, Edge or Safari.</p>}
    </div>
  );
}

function IosHint() {
  return <p className="text-ink-2">On iPhone, add Niyyah to your Home Screen first: tap <Share size={14} className="inline" /> Share, then Add to Home Screen. Open it from there and turn notifications on.</p>;
}

/** A one-time nudge on Today. Hidden once on, denied, or dismissed. */
export function PushNudge() {
  const { state, enable, error } = usePush();
  const [hidden, setHidden] = useState(true);
  const [pending, start] = useTransition();
  useEffect(() => { try { setHidden(localStorage.getItem("niyyah:push-nudge") === "x"); } catch { setHidden(false); } }, []);
  if (hidden || !(state === "off" || state === "ios-install")) return null;
  const dismiss = () => { try { localStorage.setItem("niyyah:push-nudge", "x"); } catch {} setHidden(true); };
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-md border border-forest/20 bg-sage px-3 py-2">
      <Bell size={16} className="text-forest" />
      <p className="min-w-52 flex-1 text-ink-2">
        {state === "ios-install" ? <>Get a ping when someone assigns you work or asks for an update. On iPhone, tap <Share size={13} className="inline" /> then Add to Home Screen first.</>
          : error ?? <>Get a ping when someone assigns you work, asks for an update or mentions you, plus a morning brief.</>}
      </p>
      <div className="ml-auto flex gap-1">
        {state === "off" && <button className="btn btn-primary h-7 text-[13px]" disabled={pending} onClick={() => start(enable)}>Turn on</button>}
        <button className="btn btn-quiet h-7 text-[13px]" onClick={dismiss}>Not now</button>
      </div>
    </div>
  );
}
