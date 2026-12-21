import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq, or, sql, gte, ne } from "drizzle-orm";
import { FileText, Plus } from "lucide-react";
import { db, schema } from "@/db";
import { canEditTask } from "@/lib/perm";
import { requireUser } from "@/lib/auth";
import { checklistCounts, getKrOptions, getTeam } from "@/lib/queries";
import { prettyDate, todayIn, dueLabel } from "@/lib/time";
import { Avatar, ComposeButton, Empty, Lozenge, ProgressBar } from "@/components/ui";
import { PageHeader } from "@/components/page-header";
import { TaskRow } from "@/components/task-row";
import { EditProject } from "@/components/project-client";

const STATUS = { active: ["inprogress", "Active"], paused: ["moved", "Paused"], done: ["success", "Done"] } as const;

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const me = await requireUser();
  const [p] = await db.select().from(schema.projects).where(eq(schema.projects.id, id));
  if (!p) notFound();
  const T = schema.tasks;
  const today = todayIn(me.timezone);
  const [team, krs, tasks, pages] = await Promise.all([
    getTeam(), getKrOptions(),
    db.select().from(T).where(and(eq(T.projectId, id), or(ne(T.status, "done"), gte(T.completedAt, sql`now() - interval '30 days'`)))).orderBy(sql`${T.dueDate} asc nulls last`, desc(T.createdAt)),
    db.select({ id: schema.pages.id, number: schema.pages.number, title: schema.pages.title, updatedAt: schema.pages.updatedAt }).from(schema.pages).where(and(eq(schema.pages.projectId, id), eq(schema.pages.archived, false))).orderBy(desc(schema.pages.updatedAt)),
  ]);
  const [{ total, done }] = await db.select({ total: sql<number>`count(*)`.mapWith(Number), done: sql<number>`count(*) filter (where ${T.status} = 'done')`.mapWith(Number) }).from(T).where(eq(T.projectId, id));
  const steps = await checklistCounts(tasks.map((t) => t.id));
  const byId = new Map(team.map((u) => [u.id, u]));
  const krName = new Map(krs.map((k) => [k.id, k.title]));
  const [tone, label] = STATUS[p.status as keyof typeof STATUS] ?? STATUS.active;
  const row = (t: typeof tasks[number]) => ({
    id: t.id, number: t.number, title: t.title, status: t.status, priority: t.priority, kr: t.keyResultId ? krName.get(t.keyResultId) : null,
    dueLabel: dueLabel(t.dueDate, t.dueTime, today), overdue: !!t.dueDate && t.dueDate < today, assignee: t.assigneeId ? byId.get(t.assigneeId) : null, showAssignee: true, checklist: steps.get(t.id), readOnly: !canEditTask(me, t), hours: t.hours, timerAt: t.timerStartedAt?.toISOString() ?? null,
  });
  const canEdit = p.leadId === me.id || me.role === "admin";


  return (
    <div className="mx-auto max-w-[1160px] px-5 py-6 md:px-10 md:py-10">
      <PageHeader crumbs={[{ label: "Projects", href: "/projects" }, { label: p.name }]}
        title={<span className="flex items-center gap-3"><span className="h-7 w-7 flex-none rounded-md" style={{ background: p.color }} />{p.name}</span>}
        sub={<span className="flex flex-wrap items-center gap-3"><Lozenge tone={tone}>{label}</Lozenge><span className="flex items-center gap-1.5"><Avatar user={byId.get(p.leadId)} size={18} /> Led by {byId.get(p.leadId)?.name}</span>{p.targetDate && <span>Target {prettyDate(p.targetDate, today)}</span>}</span>}
        actions={<>
          {canEdit && <EditProject p={{ id: p.id, name: p.name, description: p.description ?? "", leadId: p.leadId, color: p.color, status: p.status as "active", targetDate: p.targetDate ?? "" }} team={team} />}
          <ComposeButton kind="task" defaults={{ projectId: p.id }} className="btn btn-line"><Plus size={16} /> Add task</ComposeButton>
        </>} />
      {p.description && <p className="mb-6 max-w-[70ch] whitespace-pre-wrap text-ink-2">{p.description}</p>}
      <div className="mb-8 max-w-md"><div className="mb-1 flex justify-between text-[13px]"><span className="text-ink-2">{done} of {total} tasks done</span><span className="font-semibold">{total ? Math.round((done / total) * 100) : 0}%</span></div><ProgressBar value={total ? done / total : 0} /></div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[1fr_300px]">
        <section aria-labelledby="pt-h">
          <h2 id="pt-h" className="mb-2 text-[16px]">Tasks</h2>
          {tasks.length ? (["doing", "todo", "done"] as const).map((s) => {
            const list = tasks.filter((t) => t.status === s);
            if (!list.length) return null;
            return <div key={s} className="mb-4"><p className="mb-1 px-2 text-[13px] font-semibold text-ink-3">{s === "doing" ? "In progress" : s === "todo" ? "To do" : "Done in the last 30 days"}</p>{list.map((t) => <TaskRow key={t.id} t={row(t)} />)}</div>;
          }) : <Empty scene="tasks" title="No tasks in this project yet">Add the first one with Add task.</Empty>}
        </section>
        <aside aria-labelledby="pp-h">
          <div className="mb-2 flex items-center justify-between"><h2 id="pp-h" className="text-[16px]">Pages</h2><Link href={`/pages/new?project=${p.id}`} className="btn btn-quiet h-7 px-2 text-[13px]"><Plus size={14} /> Page</Link></div>
          {pages.length ? <ul className="space-y-1">{pages.map((pg) => <li key={pg.id}><Link href={`/pages/${pg.number}`} className="flex items-center gap-2 rounded-sm px-2 py-1.5 hover:bg-line-2"><FileText size={15} className="text-forest" /><span className="truncate">{pg.title}</span></Link></li>)}</ul>
            : <p className="px-2 text-ink-3">Plans, notes and SOPs for this project will show here.</p>}
        </aside>
      </div>
    </div>
  );
}
