import Link from "next/link";
import { count, eq, and, ne, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { getTeam } from "@/lib/queries";
import { todayIn } from "@/lib/time";
import { Avatar } from "@/components/ui";
import { AddMember, EditMember, MemberToggles, ResetPassword } from "@/components/team-client";

export const metadata = { title: "Team" };

export default async function TeamPage() {
  const me = await requireUser();
  const isAdmin = me.role === "admin";
  const today = todayIn(me.timezone);
  const t = schema.tasks;
  const [team, load] = await Promise.all([getTeam(isAdmin), db.select({
    id: t.assigneeId,
    open: sql<number>`count(*) filter (where ${t.status} <> 'done')`.mapWith(Number),
    overdue: sql<number>`count(*) filter (where ${t.status} <> 'done' and ${t.dueDate} < ${today})`.mapWith(Number),
    week: sql<number>`count(*) filter (where ${t.completedAt} > now() - interval '7 days')`.mapWith(Number),
  }).from(t).groupBy(t.assigneeId)]);
  const by = new Map(load.map((l) => [l.id, l]));

  return (
    <div className="mx-auto max-w-[1080px] px-5 py-7 md:px-8">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-semibold">Team</h1>
          <p className="text-ink-2">{team.filter((u) => u.active).length} people. Select someone to see their tasks.</p>
        </div>
        {isAdmin && <AddMember />}
      </header>
      <div className="overflow-hidden rounded-lg border border-line bg-surface">
        <div className="hidden grid-cols-[1fr_90px_90px_110px] gap-4 border-b border-line-2 px-4 py-2 text-xs text-ink-3 md:grid">
          <span>Person</span><span className="text-right">Open</span><span className="text-right">Overdue</span><span className="text-right">Done this week</span>
        </div>
        {team.map((u) => {
          const l = by.get(u.id);
          return (
            <div key={u.id} className={`border-b border-line-2 px-4 py-3 last:border-0 ${u.active ? "" : "opacity-50"}`}>
              <div className="grid items-center gap-4 md:grid-cols-[1fr_90px_90px_110px]">
                <Link href={`/tasks?scope=all&who=${u.id}`} className="flex min-w-0 items-center gap-3 hover:text-forest">
                  <Avatar user={u} size={32} />
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{u.name}{u.id === me.id && <span className="font-normal text-ink-3"> (you)</span>}</span>
                    <span className="block truncate text-xs text-ink-3">{[u.title, u.city].filter(Boolean).join(", ")}</span>
                  </span>
                </Link>
                <span className="text-right font-medium md:block">{l?.open ?? 0}</span>
                <span className={`text-right ${l?.overdue ? "font-medium text-urgent" : "text-ink-3"}`}>{l?.overdue ?? 0}</span>
                <span className="text-right text-forest">{l?.week ?? 0}</span>
              </div>
              {isAdmin && <div className="mt-2.5 flex flex-wrap items-center gap-4 pl-11"><MemberToggles id={u.id} faithMode={u.faithMode} role={u.role} active={u.active} isMe={u.id === me.id} /><EditMember u={u} />{u.id !== me.id && <ResetPassword id={u.id} name={u.name} />}</div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
