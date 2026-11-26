import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, desc, eq } from "drizzle-orm";
import { ChevronLeft, MessagesSquare } from "lucide-react";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { getComments, getKrOptions, getTeam } from "@/lib/queries";
import { TaskHeader, TaskProps } from "@/components/task-detail";
import { Thread } from "@/components/thread";
import { Checklist } from "@/components/checklist";
import { Avatar } from "@/components/ui";

export default async function TaskPage({ params }: { params: Promise<{ number: string }> }) {
  const { number } = await params;
  const me = await requireUser();
  const n = Number(number);
  if (!Number.isInteger(n)) notFound();
  const [t] = await db.select().from(schema.tasks).where(eq(schema.tasks.number, n));
  if (!t) notFound();
  const [team, krs, comments, reqs, items] = await Promise.all([
    getTeam(), getKrOptions(), getComments("task", t.id),
    db.select().from(schema.requests).where(eq(schema.requests.taskId, t.id)).orderBy(desc(schema.requests.createdAt)),
    db.select().from(schema.checklistItems).where(eq(schema.checklistItems.taskId, t.id)).orderBy(asc(schema.checklistItems.position), asc(schema.checklistItems.createdAt)),
  ]);
  const byId = new Map(team.map((u) => [u.id, u]));
  const creator = byId.get(t.creatorId);
  const kr = krs.find((k) => k.id === t.keyResultId);

  return (
    <div className="mx-auto max-w-[1080px] px-5 py-6 md:px-8">
      <Link href="/tasks" className="mb-4 inline-flex items-center gap-1 text-ink-3 hover:text-ink"><ChevronLeft size={16} /> Tasks</Link>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[1fr_300px]">
        <div className="min-w-0">
          <TaskHeader t={t} canDelete={t.creatorId === me.id || me.role === "admin"} />
          <Checklist taskId={t.id} items={items.map((i) => ({ id: i.id, text: i.text, done: i.done }))} />
          {kr && (
            <Link href={`/okrs?q=${kr.quarter}#kr-${kr.id}`} className="mt-4 flex items-center gap-3 rounded-md border border-line bg-surface px-3 py-2.5 hover:border-[#C6D0C9]">
              <span className="text-xs text-ink-3">Moves</span>
              <span className="min-w-0 flex-1 truncate"><b className="font-medium">{kr.title}</b> <span className="text-ink-3">in {kr.objective}</span></span>
            </Link>
          )}
          {reqs.length > 0 && (
            <div className="mt-4 rounded-md border border-line bg-surface p-2">
              <p className="px-2 pb-1 text-xs text-ink-3">Requests about this task</p>
              {reqs.map((r) => (
                <Link key={r.id} href={`/requests/${r.number}`} className="flex items-center gap-2 rounded px-2 py-1.5 hover:bg-line-2">
                  <MessagesSquare size={14} className="text-ink-3" /><span className="flex-1 truncate">{r.title}</span><span className="text-xs capitalize text-ink-3">{r.status}</span>
                </Link>
              ))}
            </div>
          )}
          <div className="mt-8">
            <Thread parentType="task" parentId={t.id} me={me} team={team.filter((u) => u.id !== me.id)}
              items={comments.map((c) => ({ id: c.id, body: c.body, createdAt: c.createdAt.toISOString(), author: byId.get(c.authorId), mine: c.authorId === me.id, canDelete: c.authorId === me.id || me.role === "admin" }))} />
          </div>
        </div>
        <aside className="lg:sticky lg:top-6 lg:self-start">
          <TaskProps t={t} team={team} krs={krs} faith={me.faithMode} meId={me.id} />
          <p className="mt-5 flex items-center gap-2 text-xs text-ink-3"><Avatar user={creator} size={18} /> Created by {creator?.name} on {t.createdAt.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</p>
        </aside>
      </div>
    </div>
  );
}
