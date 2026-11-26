import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "./schema";

const url = process.env.DATABASE_URL ?? "postgres://postgres:postgres@localhost:5433/postgres";

const g = globalThis as unknown as { __sql?: ReturnType<typeof postgres> };
// prepare:false keeps us compatible with Neon's pooled (PgBouncer) endpoint.
const sql = g.__sql ?? postgres(url, { prepare: false, max: process.env.DATABASE_URL ? 5 : 1 });
if (process.env.NODE_ENV !== "production") g.__sql = sql;

export const db = drizzle(sql, { schema });
export { schema };
