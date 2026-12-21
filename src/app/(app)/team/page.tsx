import { PageHeader } from "@/components/page-header";
import Link from "next/link";
import { desc, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { getTeam } from "@/lib/queries";
import { addDays, fmtHours, todayIn } from "@/lib/time";
import clsx from "clsx";
import { Avatar } from "@/components/ui";
import { AddMember, EditMember, MemberToggles, ResetPassword } from "@/components/team-client";
import { ResetMfa } from "@/components/security-client";

export const metadata = { title: "Team" };

export default async function TeamPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const me = await requireUser();
  const tabParam = (await searchParams).tab;
  const isAdmin = me.role === "admin";
  const today = todayIn(me.timezone);
  const t = schema.tasks;
  const [team, load] = await Promise.all([getTeam(isAdmin), db.select({
    id: t.assigneeId,
    open: sql<number>`count(*) filter (where ${t.status} <> 'done')`.mapWith(Number),
    overdue: sql<number>`count(*) filter (where ${t.status} <> 'done' and ${t.dueDate} < ${today})`.mapWith(Number),
    week: sql<number>`count(*) filter (where ${t.completedAt} > now() - interval '7 days')`.mapWith(Number),
    due7: sql<number>`count(*) filter (where ${t.status} <> 'done' and ${t.dueDate} >= ${today} and ${t.dueDate} <= ${addDays(today, 6)})`.mapWith(Number),
  }).from(t).groupBy(t.assigneeId)]);
  // hours logged in the last 7 days, from the task history
  const e = schema.taskEvents;
  const hrs = await db.select({ id: e.actorId, h: sql<number>`coalesce(sum(greatest(0, (${e.toValue})::float - coalesce((${e.fromValue})::float, 0))), 0)`.mapWith(Number) })
    .from(e).where(sql`${e.field} = 'hours' and ${e.createdAt} > now() - interval '7 days'`).groupBy(e.actorId);
  const hoursBy = new Map(hrs.map((r) => [r.id, r.h]));
  const tab = isAdmin && (tabParam === "members" || tabParam === "security") ? tabParam : "workload";
  const maxDue = Math.max(5, ...load.map((l) => l.due7));
  const by = new Map(load.map((l) => [l.id, l]));
  const log = isAdmin ? await db.select().from(schema.auditLog).orderBy(desc(schema.auditLog.createdAt)).limit(60) : [];
  const nameOf = new Map(team.map((u) => [u.id, u.name]));
  const mfa = new Map((isAdmin ? await db.select({ id: schema.users.id, on: schema.users.mfaEnabledAt }).from(schema.users) : []).map((r) => [r.id, !!r.on]));

  return (
    <div className="mx-auto max-w-[1160px] px-5 py-6 md:px-10 md:py-10">
      <PageHeader title="Team"
        sub={`${team.filter((u) => u.active).length} people. Who's carrying what this week, and who might need a hand.`}
        actions={isAdmin && tab === "members" ? <AddMember /> : undefined} />
      {isAdmin && (
        <nav aria-label="Team views" className="-mt-2 mb-5 flex gap-1 border-b border-line">
          {([["workload", "Workload"], ["members", "Members"], ["security", "Security log"]] as const).map(([k, l]) => (
            <Link key={k} href={`/team?tab=${k}`} aria-current={tab === k ? "page" : undefined}
              className={clsx("-mb-px flex min-h-11 items-center border-b-2 px-3 text-[15px]", tab === k ? "border-sky-deep font-semibold" : "border-transparent text-ink-2 hover:text-ink")}>{l}</Link>
          ))}
        </nav>
      )}

      {tab === "workload" && (
        <ul className="divide-y divide-line-2 border-y border-line">
          {team.filter((u) => u.active).map((u) => {
            const l = by.get(u.id);
            const h = hoursBy.get(u.id) ?? 0;
            const due = l?.due7 ?? 0;
            return (
              <li key={u.id}>
                <Link href={`/tasks?scope=all&who=${u.id}`} className="-mx-2 grid gap-3 rounded-[10px] px-2 py-4 hover:bg-surface-2 md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] md:items-center">
                  <span className="flex min-w-0 items-center gap-3">
                    <Avatar user={u} size={36} />
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{u.name}{u.id === me.id && <span className="font-normal text-ink-3"> (you)</span>}</span>
                      <span className="block truncate text-[13px] text-ink-3">{[u.title, u.city].filter(Boolean).join(", ")}</span>
                    </span>
                  </span>
                  <span className="min-w-0">
                    <span className="flex flex-wrap gap-x-4 gap-y-1 text-[14px]">
                      <span><b className="font-semibold tabular-nums">{l?.open ?? 0}</b> <span className="text-ink-3">open</span></span>
                      <span><b className={clsx("font-semibold tabular-nums", (l?.overdue ?? 0) > 0 && "text-warn-text")}>{l?.overdue ?? 0}</b> <span className="text-ink-3">late</span></span>
                      <span><b className="font-semibold tabular-nums text-success">{l?.week ?? 0}</b> <span className="text-ink-3">done this week</span></span>
                      <span><b className="font-semibold tabular-nums">{fmtHours(h)}</b> <span className="text-ink-3">logged this week</span></span>
                    </span>
                    <span className="mt-2 flex items-center gap-2 text-[13px] text-ink-3">
                      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-line-2"><span className={clsx("block h-full rounded-full", due >= 15 ? "bg-high" : "bg-sky-deep")} style={{ width: `${Math.min(100, (due / maxDue) * 100)}%` }} /></span>
                      <span className="w-[118px] flex-none text-right">{due} due in 7 days{due >= 15 ? ", heavy" : ""}</span>
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {tab === "members" && (
        <ul className="divide-y divide-line-2 border-y border-line">
          {team.map((u) => (
            <li key={u.id} className={clsx("py-4", !u.active && "opacity-60")}>
              <div className="flex items-center gap-3">
                <Avatar user={u} size={36} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{u.name}{u.id === me.id && <span className="font-normal text-ink-3"> (you)</span>}</p>
                  <p className="truncate text-[13px] text-ink-3">{[u.title, u.city].filter(Boolean).join(", ")}</p>
                </div>
                {mfa.get(u.id) ? <span className="lozenge lz-success">Two-step on</span> : <span className="lozenge lz-default">No two-step</span>}
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 md:pl-12">
                <MemberToggles id={u.id} faithMode={u.faithMode} role={u.role} active={u.active} isMe={u.id === me.id} />
                <EditMember u={u} />
                {u.id !== me.id && <ResetPassword id={u.id} name={u.name} />}
                {mfa.get(u.id) && u.id !== me.id && <ResetMfa id={u.id} name={u.name} />}
              </div>
            </li>
          ))}
        </ul>
      )}

      {tab === "security" && (
        <section aria-labelledby="audit-h">
          <h2 id="audit-h" className="sr-only">Security log</h2>
          <p className="mb-3 text-ink-3">Sign-ins, failed attempts, access changes and deletions. Visible to admins only.</p>
          <div className="overflow-x-auto rounded-lg border border-line">
            <table className="w-full min-w-[640px] text-left text-[13px]">
              <thead><tr className="border-b-2 border-line text-[13px] font-semibold text-ink-3"><th className="px-3 py-2">When</th><th className="px-3 py-2">Who</th><th className="px-3 py-2">What</th><th className="px-3 py-2">Detail</th><th className="px-3 py-2">IP</th></tr></thead>
              <tbody>
                {log.map((e) => (
                  <tr key={e.id} className="border-b border-line last:border-0">
                    <td className="whitespace-nowrap px-3 py-2 text-ink-2">{e.createdAt.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</td>
                    <td className="px-3 py-2">{e.actorId ? nameOf.get(e.actorId) ?? "Former member" : "Unknown"}</td>
                    <td className="px-3 py-2"><span className={`lozenge ${e.action.includes("failed") || e.action.includes("blocked") ? "lz-removed" : e.action.includes("deleted") || e.action.includes("revoked") || e.action.includes("reset") ? "lz-moved" : "lz-default"}`}>{e.action.replace(/[._]/g, " ")}</span></td>
                    <td className="max-w-[280px] truncate px-3 py-2 text-ink-2" title={e.target ?? ""}>{e.target}</td>
                    <td className="px-3 py-2 text-ink-3">{e.ip}</td>
                  </tr>
                ))}
                {!log.length && <tr><td colSpan={5} className="px-3 py-4 text-ink-3">Nothing logged yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
