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
    const host = new URL(url).hostname;
    console.log(`[db] neon-http host region=${host.split(".")[1]} function region=${process.env.VERCEL_REGION ?? "local"}`);
    return drizzleNeon(neon(url), { schema }) as unknown as DB;
  }
  return drizzlePg(postgres(url, { prepare: false, max: 5 }), { schema });
}

export const db = g.__db ?? create();
if (process.env.NODE_ENV !== "production") g.__db = db;
export { schema };
