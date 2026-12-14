import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";

type Settings = { requireMfa: boolean };
const DEFAULTS: Settings = { requireMfa: false };

export async function getSetting<K extends keyof Settings>(key: K): Promise<Settings[K]> {
  const [row] = await db.select({ value: schema.appSettings.value }).from(schema.appSettings).where(eq(schema.appSettings.key, key));
  return (row?.value as Settings[K] | undefined) ?? DEFAULTS[key];
}
