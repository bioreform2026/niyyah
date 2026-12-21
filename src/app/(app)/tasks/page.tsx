import { SectionTabs } from "@/components/section-tabs";
import { ListChecks } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import Link from "next/link";
import { and, asc, desc, eq, ilike, isNull, ne, or, sql, gte, type SQL } from "drizzle-orm";
import clsx from "clsx";
import { Download, Plus, Rows3, Columns3 } from "lucide-react";
import { db, schema } from "@/db";
import { canEditTask } from "@/lib/perm";
import { SortableTasks } from "@/components/sortable-tasks";
import { requireUser } from "@/lib/auth";
import { checklistCounts, getKrOptions, getProjects, getTeam, parentTitles } from "@/lib/queries";
import { prettyDate, todayIn, blockLabel, dueLabel } from "@/lib/time";
import { TaskRow, type RowTask } from "@/components/task-row";
import { Board } from "@/components/board";
import { RoutineRow } from "@/components/routine-row";
import { ComposeButton, Empty } from "@/components/ui";

export const metadata = { title: "Tasks" };

const SCOPES = [["mine", "Assigned to me"], ["delegated", "I delegated"], ["all", "Everyone"], ["routines", "Routines"]] as const;

export default async function TasksPage({ searchParams }: { searchParams: Promise<{ scope?: string; view?: string; q?: string; who?: string; kr?: string; project?: string }> }) {
  const sp = await searchParams;
  const me = await requireUser();
  const scope = SCOPES.some(([s]) => s === sp.scope) ? sp.scope! : "mine";
  const view = sp.view === "board" ? "board" : "list";
  const today = todayIn(me.timezone);
  const [team, krs, projects] = await Promise.all([getTeam(), getKrOptions(), getProjects()]);
  const byId = new Map(team.map((u) => [u.id, u]));
  const krName = new Map(krs.map((k) => [k.id, k.title]));

  const where: SQL[] = [];
  if (scope === "mine") where.push(eq(schema.tasks.assigneeId, me.id));
  if (scope === "delegated") where.push(and(eq(schema.tasks.creatorId, me.id), ne(schema.tasks.assigneeId, me.id))!);
  if (sp.who) where.push(eq(schema.tasks.assigneeId, sp.who));
  if (sp.kr === "none") where.push(sql`${schema.tasks.keyResultId} is null`);
  else if (sp.kr) where.push(eq(schema.tasks.keyResultId, sp.kr));
  if (sp.q) where.push(ilike(schema.tasks.title, `%${sp.q.slice(0, 100).replace(/[\\%_]/g, (c) => `\\${c}`)}%`));
  if (sp.project && /^[0-9a-f-]{36}$/.test(sp.project)) where.push(eq(schema.tasks.projectId, sp.project));
  // missed copies of routines from earlier days are not shown as open work
  where.push(or(isNull(schema.tasks.routineId), sql`${schema.tasks.dueDate} >= ${today}`, eq(schema.tasks.status, "done"))!);
  // hide done tasks older than two weeks
  where.push(or(ne(schema.tasks.status, "done"), gte(schema.tasks.completedAt, sql`now() - interval '14 days'`))!);

  const rows = scope === "routines" ? [] : await db.select().from(schema.tasks).where(and(...where)).orderBy(
    // your own list keeps the order you dragged it into
    ...(scope === "mine" ? [sql`${schema.tasks.rank} asc nulls last`] : []),
    sql`case ${schema.tasks.priority} when 'urgent' then 0 when 'high' then 1 when 'normal' then 2 else 3 end`,
    sql`${schema.tasks.dueDate} asc nulls last`, desc(schema.tasks.createdAt)).limit(400);

  const routines = scope === "routines"
    ? await db.select().from(schema.routines).where(me.role === "admin" ? undefined : or(eq(schema.routines.assigneeId, me.id), eq(schema.routines.creatorId, me.id))).orderBy(desc(schema.routines.active), asc(schema.routines.createdAt))
    : [];
  const [steps, parents] = await Promise.all([checklistCounts(rows.map((t) => t.id)), parentTitles(rows.map((t) => t.parentId))]);
  const toRow = (t: typeof rows[number]): RowTask => ({
    id: t.id, number: t.number, title: t.title, status: t.status, priority: t.priority,
    kr: t.keyResultId ? krName.get(t.keyResultId) : null,
    dueLabel: dueLabel(t.dueDate, t.dueTime, today), overdue: !!t.dueDate && t.dueDate < today,
    assignee: t.assigneeId ? byId.get(t.assigneeId) : null, showAssignee: scope !== "mine", readOnly: !canEditTask(me, t),
    meta: t.parentId && parents.get(t.parentId) ? `in ${parents.get(t.parentId)}` : t.block && t.dueDate === today ? blockLabel(me, t.block, today) : null, repeat: !!t.routineId, checklist: steps.get(t.id),
  });
  const all = rows.map(toRow);

  const qs = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams(Object.entries({ scope, view, q: sp.q, who: sp.who, kr: sp.kr, project: sp.project, ...patch }).filter(([, v]) => v) as [string, string][]);
    return `/tasks?${p}`;
  };

  return (
    <div className="mx-auto max-w-[1180px] px-5 py-7 md:px-8">
      <SectionTabs section="tasks" current="/tasks" />
      <PageHeader hideTitle title="Tasks" icon={<ListChecks />} tone="green"
        sub="Everything the team is doing, in one list or on a board. Filter by person, project or due date."
        guide={{ id: "tasks", scene: "tasks", steps: [
          { title: "Add in one line", text: "Press C or tap +. Write “Send samples fri 5pm @azhar !high” and Niyyah fills in the rest." },
          { title: "Break it down", text: "Open a task to add sub-tasks, a checklist, files and comments. Progress fills as steps get done." },
          { title: "Tick, swipe, snooze", text: "Tick the circle when done. On a phone, swipe right to finish or left to snooze." },
        ] }}
        actions={<>
          <a href="/api/export/tasks" className="btn btn-line hidden sm:inline-flex" download><Download size={15} /> Export CSV</a>
          <ComposeButton className="btn btn-primary"><Plus size={15} /> New task</ComposeButton>
        </>} />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex gap-5 border-b-2 border-line" role="tablist">
          {SCOPES.map(([s, l]) => (
            <Link key={s} href={qs({ scope: s, who: undefined })} role="tab" aria-selected={scope === s}
              className={clsx("-mb-0.5 border-b-2 pb-2 font-medium", scope === s ? "border-forest text-forest" : "border-transparent text-ink-2 hover:text-ink")}>{l}</Link>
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

      {scope !== "routines" && projects.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-1.5" aria-label="Filter by project">
          <FilterLink href={qs({ project: undefined })} on={!sp.project}>All projects</FilterLink>
          {projects.map((p) => <FilterLink key={p.id} href={qs({ project: p.id })} on={sp.project === p.id}><span className="mr-1.5 inline-block h-2 w-2 rounded-sm" style={{ background: p.color }} />{p.name}</FilterLink>)}
        </div>
      )}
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
                partOfDay={blockLabel(me, r.block)} canDelete={canEditTask(me, r)}
                team={team} krs={krs} faith={me.faithMode} />
            ))}
          </div>
        ) : <Empty title="No routines yet.">Create a task and set Repeat to make one. It will show up on Today on the days it runs.</Empty>
      ) : !all.length ? (
        <Empty scene="tasks" title={sp.q ? `No tasks match “${sp.q}”.` : scope === "delegated" ? "You haven't handed anything off yet." : "Nothing here yet."}>
          Press <kbd>C</kbd> anywhere to add a task.
        </Empty>
      ) : view === "board" ? <Board tasks={all} /> : (
        <div className="space-y-6">
          {([["doing", "In progress"], ["todo", "To do"], ["done", "Done in the last 14 days"]] as const).map(([s, label]) => {
            const items = all.filter((t) => t.status === s);
            if (!items.length) return null;
            return (
              <section key={s} className="card overflow-hidden">
                <h2 className="border-b border-line-2 px-4 py-2.5 text-[15px] font-semibold">{label} <span className="font-normal text-ink-3">{items.length}</span></h2>
                <div className="p-1">{scope === "mine" && s !== "done" ? <SortableTasks rows={items} /> : items.map((t) => <TaskRow key={t.id} t={t} />)}</div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

function FilterLink({ href, on, children }: { href: string; on: boolean; children: React.ReactNode }) {
  return <Link href={href} aria-pressed={on} className={clsx("rounded-sm px-2.5 py-1 text-[13px] font-medium", on ? "bg-sage text-forest" : "bg-line-2 text-ink-2 hover:text-ink")}>{children}</Link>;
}
