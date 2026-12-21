import { asc, desc } from "drizzle-orm";
import { db, schema } from "@/db";
import { currentUser } from "@/lib/auth";
import { getKrOptions, getProjects, getTeam } from "@/lib/queries";

/** Cells that start with = + - @ could run as formulas in Excel or Sheets; prefix them so they stay text. */
const cell = (v: unknown) => {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export async function GET() {
  const me = await currentUser();
  if (!me) return new Response("Sign in required", { status: 401 });
  const [rows, team, krs, projects] = await Promise.all([
    db.select().from(schema.tasks).orderBy(asc(schema.tasks.status), desc(schema.tasks.createdAt)).limit(20000),
    getTeam(true), getKrOptions(), getProjects(),
  ]);
  const name = new Map(team.map((u) => [u.id, u.name]));
  const kr = new Map(krs.map((k) => [k.id, k.title]));
  const pr = new Map(projects.map((p) => [p.id, p.name]));
  const head = ["Key", "Title", "Status", "Priority", "Assignee", "Created by", "Project", "Key result", "Hours spent", "Due", "Completed", "Created"];
  const lines = rows.map((t) => [
    `BR-${t.number}`, t.title, t.status, t.priority, t.assigneeId ? name.get(t.assigneeId) : "", name.get(t.creatorId), t.projectId ? pr.get(t.projectId) : "",
    t.keyResultId ? kr.get(t.keyResultId) ?? "(someone's own OKR)" : "", t.hours ? String(t.hours) : "", t.dueDate ?? "", t.completedAt?.toISOString() ?? "", t.createdAt.toISOString(),
  ].map(cell).join(","));
  const csv = "﻿" + [head.join(","), ...lines].join("\r\n");
  return new Response(csv, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="niyyah-tasks-${new Date().toISOString().slice(0, 10)}.csv"`, "cache-control": "no-store" } });
}
