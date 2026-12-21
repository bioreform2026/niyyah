import "server-only";
import { and, asc, eq, inArray, type SQL } from "drizzle-orm";
import { db, schema } from "@/db";
import type { GObj } from "./goal-math";

/** Objective → key results → linked tasks → sub-tasks, for one quarter. */
export async function goalTree(quarter: string, scope: SQL): Promise<GObj[]> {
  const { objectives, keyResults, tasks } = schema;
  const objs = await db.select().from(objectives).where(and(eq(objectives.quarter, quarter), eq(objectives.archived, false), scope)).orderBy(asc(objectives.createdAt));
  if (!objs.length) return [];
  const krs = await db.select().from(keyResults).where(inArray(keyResults.objectiveId, objs.map((o) => o.id))).orderBy(asc(keyResults.createdAt));
  const linked = krs.length ? await db.select().from(tasks).where(inArray(tasks.keyResultId, krs.map((k) => k.id))).orderBy(asc(tasks.createdAt)) : [];
  const subs = linked.length ? await db.select().from(tasks).where(inArray(tasks.parentId, linked.map((t) => t.id))).orderBy(asc(tasks.position), asc(tasks.createdAt)) : [];
  return objs.map((o) => ({
    id: o.id, title: o.title, ownerId: o.ownerId, parentId: o.parentId,
    krs: krs.filter((k) => k.objectiveId === o.id).map((k) => ({
      id: k.id, title: k.title, metric: k.metric, start: k.startValue, target: k.targetValue, current: k.currentValue, unit: k.unit, ownerId: k.ownerId, weight: k.weight,
      tasks: linked.filter((t) => t.keyResultId === k.id && !t.parentId).map((t) => ({
        id: t.id, number: t.number, title: t.title, done: t.status === "done", assigneeId: t.assigneeId, creatorId: t.creatorId,
        subs: subs.filter((s) => s.parentId === t.id).map((s) => ({ id: s.id, number: s.number, title: s.title, done: s.status === "done", assigneeId: s.assigneeId, creatorId: s.creatorId })),
      })),
    })),
  }));
}
