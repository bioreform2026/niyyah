import "server-only";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import type { Routine } from "@/db/schema";
import { weekday } from "./time";

export function runsOn(r: Pick<Routine, "days" | "monthDay">, date: string) {
  if (r.monthDay) {
    const [y, m, d] = date.split("-").map(Number);
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return d === Math.min(r.monthDay, last); // the 31st runs on the last day of short months
  }
  return r.days.split(",").filter(Boolean).map(Number).includes(weekday(date));
}

const DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export function describeRepeat(r: Pick<Routine, "days" | "monthDay">) {
  if (r.monthDay) return `Monthly on day ${r.monthDay}`;
  const d = r.days.split(",").filter(Boolean).map(Number).sort();
  if (d.length === 7) return "Every day";
  if (d.join() === "1,2,3,4,5,6") return "Mon to Sat";
  if (d.join() === "1,2,3,4,5") return "Mon to Fri";
  if (d.length === 1) return `Every ${DAY[d[0]]}`;
  return d.map((x) => DAY[x]).join(", ");
}

/** Put today's copy of each matching routine on the person's list. Safe to call repeatedly. */
const done = new Map<string, string>(); // userId -> date already handled by this server instance

export async function materializeRoutines(userId: string, date: string, force = false) {
  if (!force && done.get(userId) === date) return;
  const rs = await db.select().from(schema.routines).where(and(eq(schema.routines.assigneeId, userId), eq(schema.routines.active, true)));
  const due = rs.filter((r) => runsOn(r, date));
  done.set(userId, date);
  if (!due.length) return;
  await db.insert(schema.tasks).values(due.map((r) => ({
    title: r.title, description: r.description, assigneeId: r.assigneeId, creatorId: r.creatorId,
    keyResultId: r.keyResultId, priority: r.priority, block: r.block, dueDate: date, routineId: r.id,
  }))).onConflictDoNothing({ target: [schema.tasks.routineId, schema.tasks.dueDate] });
}
