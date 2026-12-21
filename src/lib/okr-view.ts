import "server-only";
import { and, eq, or, sql } from "drizzle-orm";
import { schema } from "@/db";
import type { User } from "@/db/schema";

const O = schema.objectives;

/**
 * Two kinds of goals, never mixed:
 *  team      everyone sees them, and the team's numbers come only from these
 *  personal  one person's own; only they (and admins) see them, and they count only for that person
 */
export type OkrView = { scope: "team" } | { scope: "personal"; ownerId: string; ownerName: string; mine: boolean };

export function okrView(me: User, people: { id: string; name: string }[], v?: string): OkrView {
  // your own OKRs come first; the team's are one tap away
  if (!v || v === "mine") return { scope: "personal", ownerId: me.id, ownerName: me.name, mine: true };
  if (v && v !== "team" && me.role === "admin") {
    const u = people.find((p) => p.id === v);
    if (u) return { scope: "personal", ownerId: u.id, ownerName: u.name, mine: u.id === me.id };
  }
  return { scope: "team" };
}

/** Objectives inside one view. */
export const viewWhere = (v: OkrView) =>
  v.scope === "team" ? eq(O.scope, "team") : and(eq(O.scope, "personal"), eq(O.ownerId, v.ownerId))!;

/** Everything this person may see at all: team goals, their own personal ones, and everything for admins. */
export const visibleTo = (me: User) => (me.role === "admin" ? sql`true` : or(eq(O.scope, "team"), eq(O.ownerId, me.id))!);

export const viewParam = (v: OkrView) => (v.scope === "team" ? "team" : v.mine ? "mine" : v.ownerId);
