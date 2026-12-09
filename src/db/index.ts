import postgres from "postgres";
import { neon } from "@neondatabase/serverless";
import { drizzle as drizzlePg, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-http";
import * as schema from "./schema";

const url = process.env.DATABASE_URL ?? "postgres://postgres:postgres@localhost:5433/postgres";
const isNeon = /\.neon\.tech/.test(url);

type DB = PostgresJsDatabase<typeof schema>;
const g = globalThis as unknown as { __db?: DB };

function create(): DB {
  if (isNeon) {
    // Neon over HTTP: one round trip per query and no connection handshake, which suits serverless.
    const client = neon(url);
    // Log where the database and this function run, and one round-trip time, once per cold start.
    const host = new URL(url).hostname;
    const region = host.split(".").find((p) => /^[a-z]{2}-[a-z]+-\d$/.test(p)) ?? host;
    const t = Date.now();
    client`select current_setting('server_version') as v`.then((r) => console.log(`[db] neon region=${region} postgres=${(r[0] as { v: string }).v} function region=${process.env.VERCEL_REGION ?? "local"} round trip=${Date.now() - t}ms`)).catch(() => {});
    return drizzleNeon(client, { schema }) as unknown as DB;
  }
  return drizzlePg(postgres(url, { prepare: false, max: 5 }), { schema });
}

export const db = g.__db ?? create();
if (process.env.NODE_ENV !== "production") g.__db = db;
export { schema };
