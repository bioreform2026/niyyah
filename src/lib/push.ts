import "server-only";
import webpush from "web-push";
import { eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";

let ready: boolean | null = null;
function configure() {
  if (ready !== null) return ready;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY, priv = process.env.VAPID_PRIVATE_KEY;
  ready = !!(pub && priv);
  // The subject identifies the sender to push services; the app's own address is accepted.
  if (ready) webpush.setVapidDetails(process.env.VAPID_SUBJECT ?? "https://niyyah-iota.vercel.app", pub!, priv!);
  return ready;
}

export type PushPayload = { title: string; body: string; url: string; tag?: string };

/** Send to every device a person has turned notifications on for. Never throws. */
export async function pushTo(userId: string, payload: PushPayload) {
  if (!configure()) return;
  const subs = await db.select().from(schema.pushSubscriptions).where(eq(schema.pushSubscriptions.userId, userId));
  const dead: string[] = [];
  await Promise.allSettled(subs.map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), { TTL: 60 * 60 * 12, urgency: "normal" });
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) dead.push(s.id); // device unsubscribed or app removed
    }
  }));
  if (dead.length) await db.delete(schema.pushSubscriptions).where(inArray(schema.pushSubscriptions.id, dead));
}
