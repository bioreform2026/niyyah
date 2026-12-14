"use client";

/**
 * Talks to the Android app when Niyyah runs inside it (Capacitor injects window.Capacitor),
 * and falls back to the browser everywhere else. Nothing here is required for the web app to work.
 */

type Plugin = Record<string, (...a: unknown[]) => Promise<unknown>> & { addListener?: (e: string, cb: (x: never) => void) => unknown };
type Cap = { isNativePlatform?: () => boolean; getPlatform?: () => string; Plugins: Record<string, Plugin | undefined> };
export type Nudge = { id: number; at: string; title: string; body: string; url: string; kind: string };

const cap = (): Cap | null => (typeof window !== "undefined" && (window as unknown as { Capacitor?: Cap }).Capacitor) || null;
export const isApp = () => !!cap()?.isNativePlatform?.();
const plugin = (name: string) => (isApp() ? cap()!.Plugins[name] : undefined);

/** A small tap on the finger when something is done. */
export function buzz() {
  const h = plugin("Haptics");
  if (h) { h.impact({ style: "LIGHT" }).catch(() => {}); return; }
  if (typeof navigator !== "undefined" && "vibrate" in navigator) try { navigator.vibrate(8); } catch { /* not allowed */ }
}

async function fetchNudges(): Promise<Nudge[]> {
  const r = await fetch("/api/reminders", { cache: "no-store", credentials: "same-origin" });
  if (!r.ok) return [];
  return ((await r.json()) as { nudges: Nudge[] }).nudges;
}

/* ---------------- phone app: alarms the phone fires itself, even offline ---------------- */

let appWired = false;
async function wireApp() {
  if (appWired) return;
  appWired = true;
  const ln = plugin("LocalNotifications");
  ln?.addListener?.("localNotificationActionPerformed", (e: { notification: { extra?: { url?: string } } }) => {
    const url = e.notification?.extra?.url;
    if (url && url.startsWith("/")) location.href = url;
  });
  const app = plugin("App");
  app?.addListener?.("backButton", (e: { canGoBack: boolean }) => { if (e.canGoBack && location.pathname !== "/") history.back(); else app.minimizeApp?.().catch(() => {}); });
  app?.addListener?.("appStateChange", (s: { isActive: boolean }) => { if (s.isActive) void syncReminders(); });
  // icon shortcuts and the bubble open the app with a link like /?compose=task
  app?.addListener?.("appUrlOpen", (e: { url: string }) => window.dispatchEvent(new CustomEvent("niyyah:link", { detail: e.url })));
  try { const l = (await app?.getLaunchUrl()) as { url?: string } | undefined; if (l?.url) window.dispatchEvent(new CustomEvent("niyyah:link", { detail: l.url })); } catch { /* none */ }
  try { await plugin("StatusBar")?.setStyle({ style: "LIGHT" }); } catch { /* older Android */ }
  try {
    await ln?.createChannel({ id: "reminders", name: "Task reminders", description: "At the time you set on a task", importance: 4, visibility: 1, vibration: true });
    await ln?.createChannel({ id: "daily", name: "Daily plan", description: "Morning plan, after-prayer batches and the evening close", importance: 3, visibility: 1 });
  } catch { /* channels exist */ }
  await registerBackground();
}

async function scheduleOnPhone(nudges: Nudge[]) {
  const ln = plugin("LocalNotifications");
  if (!ln) return;
  const perm = (await ln.checkPermissions().catch(() => ({ display: "denied" }))) as { display: string };
  if (perm.display !== "granted") {
    const asked = (await ln.requestPermissions().catch(() => ({ display: "denied" }))) as { display: string };
    if (asked.display !== "granted") return;
  }
  const pending = (await ln.getPending().catch(() => ({ notifications: [] }))) as { notifications: { id: number }[] };
  if (pending.notifications.length) await ln.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) }).catch(() => {});
  void plugin("BackgroundRunner")?.dispatchEvent({ label: "in.bioreform.niyyah.sync", event: "webSynced", details: {} }).catch(() => {});
  if (!nudges.length) return;
  await ln.schedule({
    notifications: nudges.map((n) => ({
      id: n.id, title: n.title, body: n.body, schedule: { at: new Date(n.at), allowWhileIdle: true },
      extra: { url: n.url }, smallIcon: "ic_stat_niyyah", channelId: n.kind === "task" ? "reminders" : "daily",
    })),
  });
}

/** Hands the phone a device token so it can check for reminders and new assignments in the background. */
async function registerBackground() {
  const runner = plugin("BackgroundRunner");
  if (!runner) return;
  const done = localStorage.getItem("niyyah.device");
  if (done && Date.now() - Number(done) < 30 * 86400_000) return;
  const { registerDevice } = await import("./actions");
  const { token } = await registerDevice("Niyyah Android");
  await runner.dispatchEvent({ label: "in.bioreform.niyyah.sync", event: "setToken", details: { token, base: location.origin } });
  localStorage.setItem("niyyah.device", String(Date.now()));
}

/* ---------------- browser: reminders while a Niyyah tab is open ---------------- */

const timers = new Map<number, number>();
function scheduleInTab(nudges: Nudge[], onFire: (n: Nudge) => void) {
  for (const t of timers.values()) clearTimeout(t);
  timers.clear();
  const horizon = Date.now() + 12 * 3600_000; // setTimeout drifts in sleeping tabs; resync covers the rest
  for (const n of nudges) {
    const at = Date.parse(n.at);
    if (n.kind !== "task" || at > horizon) continue;
    timers.set(n.id, window.setTimeout(() => onFire(n), Math.max(0, at - Date.now())));
  }
}

async function showInBrowser(n: Nudge) {
  if ("Notification" in window && Notification.permission === "granted" && "serviceWorker" in navigator) {
    const reg = await navigator.serviceWorker.getRegistration();
    if (reg) { await reg.showNotification(n.title, { body: n.body, tag: `nudge-${n.id}`, data: { url: n.url }, icon: "/icon-192.png", badge: "/badge-96.png" }); return true; }
  }
  return false;
}

let syncing: Promise<void> | null = null;
export function syncReminders(onInTab?: (n: Nudge) => void) {
  syncing ??= (async () => {
    try {
      const nudges = await fetchNudges();
      if (isApp()) { await wireApp(); await scheduleOnPhone(nudges); }
      else scheduleInTab(nudges, async (n) => { if (!(await showInBrowser(n))) onInTab?.(n); });
    } catch { /* offline: try again on the next change or focus */ }
    finally { syncing = null; }
  })();
  return syncing;
}

/* ---------------- the bubble over other apps (Android app only) ---------------- */

export const bubble = {
  available: () => !!plugin("NiyyahBubble"),
  status: async () => ((await plugin("NiyyahBubble")?.status()) ?? { canDraw: false, running: false }) as { canDraw: boolean; running: boolean },
  requestPermission: () => plugin("NiyyahBubble")?.requestPermission(),
  start: () => plugin("NiyyahBubble")?.start(),
  stop: () => plugin("NiyyahBubble")?.stop(),
};

/** The installed app's build number, or null in a browser. */
export async function appBuild(): Promise<number | null> {
  try { const i = (await plugin("App")?.getInfo()) as { build?: string } | undefined; return i?.build ? Number(i.build) : null; } catch { return null; }
}
