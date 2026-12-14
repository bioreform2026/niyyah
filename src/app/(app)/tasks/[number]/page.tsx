import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, desc, eq, isNull } from "drizzle-orm";
import { FolderKanban, MessagesSquare, Target } from "lucide-react";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { getComments, getKrOptions, getProjects, getTeam } from "@/lib/queries";
import { blockLabel, prettyDate } from "@/lib/time";
import { TaskHeader, TaskProps } from "@/components/task-detail";
import { Thread } from "@/components/thread";
import { Checklist } from "@/components/checklist";
import { Attachments } from "@/components/attachments";
import { Avatar, Lozenge } from "@/components/ui";
import { ActivityTabs } from "@/components/activity-tabs";

const FIELD: Record<string, string> = {
  title: "title", status: "status", assigneeId: "assignee", priority: "priority", dueDate: "due date", dueTime: "due time", block: "part of day",
  keyResultId: "key result", projectId: "project", description: "description",
};
const STATUS: Record<string, string> = { todo: "To do", doing: "In progress", done: "Done" };

export default async function TaskPage({ params }: { params: Promise<{ number: string }> }) {
  const { number } = await params;
  const me = await requireUser();
  const n = Number(number);
  if (!Number.isInteger(n)) notFound();
  const [t] = await db.select().from(schema.tasks).where(eq(schema.tasks.number, n));
  if (!t) notFound();
  const [team, krs, projects, comments, reqs, items, files, events] = await Promise.all([
    getTeam(true), getKrOptions(), getProjects(), getComments("task", t.id),
    db.select().from(schema.requests).where(eq(schema.requests.taskId, t.id)).orderBy(desc(schema.requests.createdAt)),
    db.select().from(schema.checklistItems).where(eq(schema.checklistItems.taskId, t.id)).orderBy(asc(schema.checklistItems.position), asc(schema.checklistItems.createdAt)),
    db.select().from(schema.attachments).where(and(eq(schema.attachments.parentType, "task"), eq(schema.attachments.parentId, t.id), isNull(schema.attachments.deletedAt))).orderBy(asc(schema.attachments.createdAt)),
    db.select().from(schema.taskEvents).where(eq(schema.taskEvents.taskId, t.id)).orderBy(desc(schema.taskEvents.createdAt)).limit(100),
  ]);
  const byId = new Map(team.map((u) => [u.id, u]));
  const creator = byId.get(t.creatorId);
  const kr = krs.find((k) => k.id === t.keyResultId);
  const project = projects.find((p) => p.id === t.projectId);
  let lead: string | undefined;
  if (t.projectId) [{ lead }] = await db.select({ lead: schema.projects.leadId }).from(schema.projects).where(eq(schema.projects.id, t.projectId));
  const canEdit = me.role === "admin" || t.creatorId === me.id || t.assigneeId === me.id || lead === me.id;
  const active = team.filter((u) => u.active);

  // turn stored values into words people recognise
  const show = (field: string, v: string | null) => {
    if (v == null || v === "") return "none";
    if (field === "assigneeId") return byId.get(v)?.name ?? "someone";
    if (field === "status") return STATUS[v] ?? v;
    if (field === "keyResultId") return krs.find((k) => k.id === v)?.title ?? "a key result";
    if (field === "projectId") return projects.find((p) => p.id === v)?.name ?? "a project";
    if (field === "dueDate") return prettyDate(v);
    if (field === "block") return blockLabel(me, v as never);
    return v;
  };
  const history = events.map((e) => ({
    id: e.id, at: e.createdAt.toISOString(), who: byId.get(e.actorId),
    text: e.field === "created" ? "created the task"
      : e.field === "description" ? "edited the description"
      : `changed ${FIELD[e.field] ?? e.field} from “${show(e.field, e.fromValue)}” to “${show(e.field, e.toValue)}”`,
  }));

  return (
    <div className="mx-auto max-w-[1100px] px-5 py-6 md:px-8">
      <nav aria-label="Breadcrumb" className="mb-3 flex flex-wrap items-center gap-1 text-[13px] text-ink-3">
        {project ? <><Link href="/projects" className="hover:text-ink hover:underline">Projects</Link><span aria-hidden>/</span><Link href={`/projects/${project.id}`} className="hover:text-ink hover:underline">{project.name}</Link></>
          : <Link href="/tasks" className="hover:text-ink hover:underline">Tasks</Link>}
        <span aria-hidden>/</span><span>BR-{t.number}</span>
      </nav>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[1fr_300px]">
        <div className="min-w-0">
          <TaskHeader t={t} canDelete={t.creatorId === me.id || me.role === "admin"} canEdit={canEdit} />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Lozenge tone={t.status === "done" ? "success" : t.status === "doing" ? "inprogress" : "default"}>{STATUS[t.status]}</Lozenge>
            {project && <Link href={`/projects/${project.id}`} className="flex items-center gap-1 rounded-sm bg-line-2 px-1.5 text-[13px] leading-6 text-ink-2 hover:text-forest"><FolderKanban size={13} />{project.name}</Link>}
            {kr && <Link href={`/okrs?q=${kr.quarter}#kr-${kr.id}`} className="flex items-center gap-1 rounded-sm bg-line-2 px-1.5 text-[13px] leading-6 text-ink-2 hover:text-forest"><Target size={13} />{kr.title}</Link>}
          </div>
          <Checklist taskId={t.id} items={items.map((i) => ({ id: i.id, text: i.text, done: i.done }))} canEdit={canEdit} />
          <Attachments parentType="task" parentId={t.id} canUpload={canEdit}
            items={files.map((a) => ({ id: a.id, url: a.url, name: a.name, contentType: a.contentType, size: a.size, by: byId.get(a.uploaderId)?.name.split(" ")[0], canDelete: a.uploaderId === me.id || me.role === "admin" }))} />
          {reqs.length > 0 && (
            <section className="mt-6" aria-labelledby="rq-h">
              <h2 id="rq-h" className="mb-2 text-[16px]">Requests about this task</h2>
              {reqs.map((r) => (
                <Link key={r.id} href={`/requests/${r.number}`} className="flex items-center gap-2 rounded-sm px-2 py-1.5 hover:bg-line-2">
                  <MessagesSquare size={14} className="text-ink-3" /><span className="flex-1 truncate">{r.title}</span>
                  <Lozenge tone={r.status === "open" ? "moved" : r.status === "answered" ? "inprogress" : "success"}>{r.status === "open" ? "Waiting" : r.status === "answered" ? "Replied" : "Closed"}</Lozenge>
                </Link>
              ))}
            </section>
          )}
          <div className="mt-8">
            <ActivityTabs comments={
              <Thread parentType="task" parentId={t.id} me={me} team={active.filter((u) => u.id !== me.id)}
                items={comments.map((c) => ({ id: c.id, body: c.body, createdAt: c.createdAt.toISOString(), author: byId.get(c.authorId), mine: c.authorId === me.id, canDelete: c.authorId === me.id || me.role === "admin" }))} />
            } history={history} commentCount={comments.length} />
          </div>
        </div>
        <aside className="lg:sticky lg:top-16 lg:self-start">
          <TaskProps t={t} team={active} krs={krs} projects={projects} faith={me.faithMode} meId={me.id} canEdit={canEdit} />
          <p className="mt-5 flex items-center gap-2 text-xs text-ink-3"><Avatar user={creator} size={18} /> Created by {creator?.name} on {t.createdAt.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</p>
        </aside>
      </div>
    </div>
  );
}
