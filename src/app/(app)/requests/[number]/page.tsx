import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq, isNull } from "drizzle-orm";
import clsx from "clsx";
import { ChevronLeft, CircleDot, Target } from "lucide-react";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { getComments, getKrOptions, getTeam } from "@/lib/queries";
import { prettyDate, todayIn } from "@/lib/time";
import { Thread } from "@/components/thread";
import { Attachments } from "@/components/attachments";
import { RequestActions } from "@/components/request-actions";
import { RequestEdit } from "@/components/request-edit";
import { Avatar } from "@/components/ui";
import { PRIORITY, STATUS_LABEL, STATUS_STYLE } from "@/lib/labels";

export default async function RequestPage({ params }: { params: Promise<{ number: string }> }) {
  const { number } = await params;
  const me = await requireUser();
  const n = Number(number);
  if (!Number.isInteger(n)) notFound();
  const [r] = await db.select().from(schema.requests).where(eq(schema.requests.number, n));
  if (!r) notFound();
  const [team, krs, comments, files] = await Promise.all([getTeam(true), getKrOptions(), getComments("request", r.id),
    db.select().from(schema.attachments).where(and(eq(schema.attachments.parentType, "request"), eq(schema.attachments.parentId, r.id), isNull(schema.attachments.deletedAt))).orderBy(asc(schema.attachments.createdAt))]);
  const [task] = r.taskId ? await db.select().from(schema.tasks).where(eq(schema.tasks.id, r.taskId)) : [];
  const byId = new Map(team.map((u) => [u.id, u]));
  const from = byId.get(r.fromId), to = byId.get(r.toId);
  const kr = krs.find((k) => k.id === r.keyResultId);
  const today = todayIn(me.timezone);

  return (
    <div className="mx-auto max-w-[1160px] px-5 py-6 md:px-10 md:py-10">
      <Link href="/requests" className="mb-4 inline-flex items-center gap-1 text-ink-3 hover:text-ink"><ChevronLeft size={16} /> Requests</Link>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[1fr_280px]">
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center gap-2 text-ink-3">
            RQ-{r.number}, {r.type === "ticket" ? "ticket" : "update request"}
            <span className={STATUS_STYLE[r.status]}>{STATUS_LABEL[r.status]}</span>
            {(r.fromId === me.id || me.role === "admin") && (
              <span className="ml-auto"><RequestEdit r={{ id: r.id, type: r.type, title: r.title, body: r.body, toId: r.toId, priority: r.priority, dueDate: r.dueDate }} team={team.filter((u) => u.active)} /></span>
            )}
          </div>
          <h1 className="text-[24px] leading-7 leading-tight">{r.title}</h1>
          <div className="mt-4 flex gap-3 rounded-lg border border-line bg-surface p-4">
            <Avatar user={from} size={28} />
            <div className="min-w-0">
              <p className="text-[13px]"><b>{from?.name}</b> asked <b>{to?.name}</b> <span className="text-ink-3">{r.createdAt.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span></p>
              <p className="mt-1 whitespace-pre-wrap">{r.body || <span className="text-ink-3">No details added.</span>}</p>
            </div>
          </div>
          <Attachments parentType="request" parentId={r.id} canUpload={r.fromId === me.id || r.toId === me.id || me.role === "admin"}
            items={files.map((a) => ({ id: a.id, url: a.url, name: a.name, contentType: a.contentType, size: a.size, by: byId.get(a.uploaderId)?.name.split(" ")[0], canDelete: a.uploaderId === me.id || me.role === "admin" }))} />
          <div className="mt-8">
            <Thread parentType="request" parentId={r.id} me={me} team={team.filter((u) => u.id !== me.id && u.active)} placeholder={me.id === r.toId ? "Write your update" : "Add a follow-up"}
              items={comments.map((c) => ({ id: c.id, body: c.body, createdAt: c.createdAt.toISOString(), author: byId.get(c.authorId), mine: c.authorId === me.id, canDelete: c.authorId === me.id || me.role === "admin" }))} />
          </div>
        </div>
        <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          <RequestActions id={r.id} status={r.status} canTask={!r.taskId && r.type === "ticket"} />
          <dl className="space-y-3 rounded-lg border border-line bg-surface p-4">
            <Row k="From"><span className="flex items-center gap-2"><Avatar user={from} size={18} />{from?.name}</span></Row>
            <Row k="To"><span className="flex items-center gap-2"><Avatar user={to} size={18} />{to?.name}</span></Row>
            <Row k="Priority">{PRIORITY[r.priority].label}</Row>
            {r.dueDate && <Row k="Needed by"><span className={clsx(r.dueDate < today && r.status === "open" && "font-medium text-urgent")}>{prettyDate(r.dueDate, today)}</span></Row>}
            {task && <Row k="Task"><Link href={`/tasks/${task.number}`} className="flex items-center gap-1 text-forest hover:underline"><CircleDot size={13} /> BR-{task.number}</Link></Row>}
            {kr && <Row k="Key result"><Link href={`/goals#kr-${kr.id}`} className="flex items-start gap-1 text-forest hover:underline"><Target size={13} className="mt-1 flex-none" />{kr.title}</Link></Row>}
          </dl>
        </aside>
      </div>
    </div>
  );
}

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return <div><dt className="text-[13px] text-ink-3">{k}</dt><dd className="mt-0.5">{children}</dd></div>;
}
