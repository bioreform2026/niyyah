import Link from "next/link";
import { and, asc, desc, eq, ilike, isNull, ne, or, sql, gte, type SQL } from "drizzle-orm";
import clsx from "clsx";
import { Plus, Rows3, Columns3 } from "lucide-react";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { checklistCounts, getKrOptions, getTeam } from "@/lib/queries";
import { prettyDate, todayIn, blockLabel } from "@/lib/time";
import { TaskRow, type RowTask } from "@/components/task-row";
import { Board } from "@/components/board";
import { RoutineRow } from "@/components/routine-row";
import { ComposeButton, Empty } from "@/components/ui";

export const metadata = { title: "Tasks" };

const SCOPES = [["mine", "Assigned to me"], ["delegated", "I delegated"], ["all", "Everyone"], ["routines", "Routines"]] as const;

export default async function TasksPage({ searchParams }: { searchParams: Promise<{ scope?: string; view?: string; q?: string; who?: string; kr?: string }> }) {
  const sp = await searchParams;
  const me = await requireUser();
  const scope = SCOPES.some(([s]) => s === sp.scope) ? sp.scope! : "mine";
  const view = sp.view === "board" ? "board" : "list";
  const today = todayIn(me.timezone);
  const [team, krs] = await Promise.all([getTeam(), getKrOptions()]);
  const byId = new Map(team.map((u) => [u.id, u]));
  const krName = new Map(krs.map((k) => [k.id, k.title]));

  const where: SQL[] = [];
  if (scope === "mine") where.push(eq(schema.tasks.assigneeId, me.id));
  if (scope === "delegated") where.push(and(eq(schema.tasks.creatorId, me.id), ne(schema.tasks.assigneeId, me.id))!);
  if (sp.who) where.push(eq(schema.tasks.assigneeId, sp.who));
  if (sp.kr === "none") where.push(sql`${schema.tasks.keyResultId} is null`);
  else if (sp.kr) where.push(eq(schema.tasks.keyResultId, sp.kr));
  if (sp.q) where.push(ilike(schema.tasks.title, `%${sp.q}%`));
  // missed copies of routines from earlier days are not shown as open work
  where.push(or(isNull(schema.tasks.routineId), sql`${schema.tasks.dueDate} >= ${today}`, eq(schema.tasks.status, "done"))!);
  // hide done tasks older than two weeks
  where.push(or(ne(schema.tasks.status, "done"), gte(schema.tasks.completedAt, sql`now() - interval '14 days'`))!);

  const rows = scope === "routines" ? [] : await db.select().from(schema.tasks).where(and(...where)).orderBy(
    sql`case ${schema.tasks.priority} when 'urgent' then 0 when 'high' then 1 when 'normal' then 2 else 3 end`,
    sql`${schema.tasks.dueDate} asc nulls last`, desc(schema.tasks.createdAt)).limit(400);

  const routines = scope === "routines"
    ? await db.select().from(schema.routines).where(me.role === "admin" ? undefined : or(eq(schema.routines.assigneeId, me.id), eq(schema.routines.creatorId, me.id))).orderBy(desc(schema.routines.active), asc(schema.routines.createdAt))
    : [];
  const steps = await checklistCounts(rows.map((t) => t.id));
  const toRow = (t: typeof rows[number]): RowTask => ({
    id: t.id, number: t.number, title: t.title, status: t.status, priority: t.priority,
    kr: t.keyResultId ? krName.get(t.keyResultId) : null,
    dueLabel: t.dueDate ? prettyDate(t.dueDate, today) : null, overdue: !!t.dueDate && t.dueDate < today,
    assignee: t.assigneeId ? byId.get(t.assigneeId) : null, showAssignee: scope !== "mine",
    meta: t.block && t.dueDate === today ? blockLabel(me, t.block, today) : null, repeat: !!t.routineId, checklist: steps.get(t.id),
  });
  const all = rows.map(toRow);

  const qs = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams(Object.entries({ scope, view, q: sp.q, who: sp.who, kr: sp.kr, ...patch }).filter(([, v]) => v) as [string, string][]);
    return `/tasks?${p}`;
  };

  return (
    <div className="mx-auto max-w-[1180px] px-5 py-7 md:px-8">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[26px] font-semibold">Tasks</h1>
        <ComposeButton className="btn btn-primary"><Plus size={15} /> New task</ComposeButton>
      </header>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex rounded-md border border-line bg-surface p-0.5" role="tablist">
          {SCOPES.map(([s, l]) => (
            <Link key={s} href={qs({ scope: s, who: undefined })} role="tab" aria-selected={scope === s}
              className={clsx("rounded px-3 py-1 text-[13px]", scope === s ? "bg-forest text-white" : "text-ink-2 hover:bg-line-2")}>{l}</Link>
          ))}
        </div>
        <form className="flex-1 sm:max-w-64" action="/tasks">
          <input type="hidden" name="scope" value={scope} /><input type="hidden" name="view" value={view} />
          <input name="q" defaultValue={sp.q} placeholder="Filter by title" className="field h-8 py-0" />
        </form>
        <div className="ml-auto flex items-center gap-1">
          <FilterLink href={qs({ kr: sp.kr === "none" ? undefined : "none" })} on={sp.kr === "none"}>One-time only</FilterLink>
          <Link href={qs({ view: "list" })} aria-label="List view" className={clsx("btn h-8 px-2", view === "list" ? "bg-sage text-forest" : "btn-quiet")}><Rows3 size={16} /></Link>
          <Link href={qs({ view: "board" })} aria-label="Board view" className={clsx("btn h-8 px-2", view === "board" ? "bg-sage text-forest" : "btn-quiet")}><Columns3 size={16} /></Link>
        </div>
      </div>

      {scope === "all" && (
        <div className="mb-4 flex flex-wrap gap-1.5">
          <FilterLink href={qs({ who: undefined })} on={!sp.who}>All people</FilterLink>
          {team.map((u) => <FilterLink key={u.id} href={qs({ who: u.id })} on={sp.who === u.id}>{u.name.split(" ")[0]}</FilterLink>)}
        </div>
      )}

      {scope === "routines" ? (
        routines.length ? (
          <div className="overflow-hidden rounded-lg border border-line bg-surface">
            {routines.map((r) => (
              <RoutineRow key={r.id} r={r} assignee={byId.get(r.assigneeId)} kr={r.keyResultId ? krName.get(r.keyResultId) : null}
                partOfDay={blockLabel(me, r.block)} canDelete={r.creatorId === me.id || r.assigneeId === me.id || me.role === "admin"}
                team={team} krs={krs} faith={me.faithMode} />
            ))}
          </div>
        ) : <Empty title="No routines yet.">Create a task and set Repeat to make one. It will show up on Today on the days it runs.</Empty>
      ) : !all.length ? (
        <Empty title={sp.q ? `No tasks match “${sp.q}”.` : scope === "delegated" ? "You haven't handed anything off yet." : "Nothing here yet."}>
          Press <kbd>C</kbd> anywhere to add a task.
        </Empty>
      ) : view === "board" ? <Board tasks={all} /> : (
        <div className="space-y-6">
          {([["doing", "In progress"], ["todo", "To do"], ["done", "Done in the last 14 days"]] as const).map(([s, label]) => {
            const items = all.filter((t) => t.status === s);
            if (!items.length) return null;
            return (
              <section key={s}>
                <h2 className="mb-1 border-b border-line-2 px-2 pb-1.5 text-[15px] font-semibold">{label} <span className="font-normal text-ink-3">{items.length}</span></h2>
                {items.map((t) => <TaskRow key={t.id} t={t} />)}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

function FilterLink({ href, on, children }: { href: string; on: boolean; children: React.ReactNode }) {
  return <Link href={href} className={clsx("rounded-full border px-2.5 py-0.5 text-[13px]", on ? "border-forest bg-sage text-forest" : "border-line bg-surface text-ink-2 hover:border-[#C6D0C9]")}>{children}</Link>;
}
