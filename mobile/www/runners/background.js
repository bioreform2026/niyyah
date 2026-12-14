// Niyyah background check. Android runs this about every 15 minutes, even when the app is closed.
// It tells you about new assignments, mentions and requests, and keeps task reminders coming
// if the app hasn't been opened in a while. The app itself schedules the full week when opened.

const KEY = { token: "niyyah.token", base: "niyyah.base", since: "niyyah.since", webSync: "niyyah.webSync" };
const get = (k) => { try { return CapacitorKV.get(k)?.value || ""; } catch (e) { return ""; } };

addEventListener("setToken", (resolve, reject, args) => {
  try {
    if (args && args.token) CapacitorKV.set(KEY.token, String(args.token));
    if (args && args.base && /^https:\/\//.test(args.base)) CapacitorKV.set(KEY.base, String(args.base));
    CapacitorKV.set(KEY.since, new Date().toISOString());
    resolve();
  } catch (e) { reject(e); }
});

addEventListener("webSynced", (resolve) => {
  try { CapacitorKV.set(KEY.webSync, String(Date.now())); } catch (e) { /* ignore */ }
  resolve();
});

addEventListener("checkIn", async (resolve, reject) => {
  try {
    const token = get(KEY.token);
    const base = get(KEY.base) || "https://niyyah-iota.vercel.app";
    if (!token) { resolve(); return; }
    const since = get(KEY.since) || new Date(Date.now() - 15 * 60000).toISOString();
    const res = await fetch(`${base}/api/device/sync?since=${encodeURIComponent(since)}`, { headers: { Authorization: `Bearer ${token}` } });
    if (res.status === 401) { CapacitorKV.remove(KEY.token); resolve(); return; }
    if (!res.ok) { resolve(); return; }
    const data = await res.json();
    CapacitorKV.set(KEY.since, data.now);

    const out = [];
    // new things for you since the last check: show now
    (data.inbox || []).slice(0, 5).forEach((n, i) => {
      out.push({ id: 800000000 + (Date.now() % 1000000) + i, title: "Niyyah", body: n.text, scheduleAt: new Date(Date.now() + 1000 + i * 300), smallIcon: "ic_stat_niyyah", extra: { url: n.href }, autoCancel: true });
    });
    // reminders: only when the app hasn't scheduled them itself in the last day
    const webSync = Number(get(KEY.webSync) || 0);
    if (Date.now() - webSync > 24 * 3600000) {
      const soon = Date.now() + 20 * 60000;
      (data.nudges || []).filter((n) => Date.parse(n.at) <= soon).forEach((n) => {
        out.push({ id: n.id, title: n.title, body: n.body, scheduleAt: new Date(Math.max(Date.parse(n.at), Date.now() + 1000)), smallIcon: "ic_stat_niyyah", extra: { url: n.url }, autoCancel: true });
      });
    }
    if (out.length) CapacitorNotifications.schedule(out);
    resolve();
  } catch (e) {
    console.error("niyyah checkIn failed", e);
    resolve(); // never let a failed check stop future ones
  }
});
