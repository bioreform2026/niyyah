import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, desc, eq, isNull } from "drizzle-orm";
import { FileText, FolderKanban, Plus, Target } from "lucide-react";
import { db, schema } from "@/db";
import { visibleTo } from "@/lib/okr-view";
import { requireUser } from "@/lib/auth";
import { getComments, getTeam } from "@/lib/queries";
import { Avatar } from "@/components/ui";
import { PageScreen } from "@/components/page-screen";
import { Thread } from "@/components/thread";
import { Attachments } from "@/components/attachments";
import { PageTree, type TreeNode } from "@/components/page-tree";

export default async function PagePage({ params, searchParams }: { params: Promise<{ number: string }>; searchParams: Promise<{ edit?: string }> }) {
  const [{ number }, sp, me] = await Promise.all([params, searchParams, requireUser()]);
  const n = Number(number);
  if (!Number.isInteger(n)) notFound();
  const [pg] = await db.select().from(schema.pages).where(eq(schema.pages.number, n));
  if (!pg) notFound();

  const [team, all, versions, files, comments, projects, objectives] = await Promise.all([
    getTeam(true),
    db.select({ id: schema.pages.id, number: schema.pages.number, title: schema.pages.title, parentId: schema.pages.parentId }).from(schema.pages).where(eq(schema.pages.archived, false)).orderBy(asc(schema.pages.position), asc(schema.pages.createdAt)),
    db.select({ id: schema.pageVersions.id, title: schema.pageVersions.title, authorId: schema.pageVersions.authorId, createdAt: schema.pageVersions.createdAt }).from(schema.pageVersions).where(eq(schema.pageVersions.pageId, pg.id)).orderBy(desc(schema.pageVersions.createdAt)).limit(30),
    db.select().from(schema.attachments).where(and(eq(schema.attachments.parentType, "page"), eq(schema.attachments.parentId, pg.id), isNull(schema.attachments.deletedAt))).orderBy(asc(schema.attachments.createdAt)),
    getComments("page", pg.id),
    db.select({ id: schema.projects.id, name: schema.projects.name }).from(schema.projects).where(eq(schema.projects.archived, false)),
    db.select({ id: schema.objectives.id, title: schema.objectives.title, quarter: schema.objectives.quarter }).from(schema.objectives).where(and(eq(schema.objectives.archived, false), visibleTo(me))).orderBy(desc(schema.objectives.quarter)),
  ]);
  const byId = new Map(team.map((u) => [u.id, u]));
  const byPage = new Map(all.map((p) => [p.id, p]));
  const crumbs: { label: string; href?: string }[] = [];
  for (let cur = pg.parentId ? byPage.get(pg.parentId) : undefined, i = 0; cur && i < 20; cur = cur.parentId ? byPage.get(cur.parentId) : undefined, i++) crumbs.unshift({ label: cur.title, href: `/pages/${cur.number}` });
  const children = all.filter((p) => p.parentId === pg.id);
  const ids = new Set(all.map((r) => r.id));
  const build = (parent: string | null): TreeNode[] => all.filter((r) => (parent ? r.parentId === parent : !r.parentId || !ids.has(r.parentId))).map((r) => ({ id: r.id, number: r.number, title: r.title, children: build(r.id) }));
  const project = projects.find((p) => p.id === pg.projectId);
  const objective = objectives.find((o) => o.id === pg.objectiveId);
  const author = byId.get(pg.authorId), editor = byId.get(pg.updatedById);
  // pages it may be moved under: anything outside its own subtree
  const sub = new Set<string>([pg.id]);
  for (let grew = true; grew;) { grew = false; for (const p of all) if (p.parentId && sub.has(p.parentId) && !sub.has(p.id)) { sub.add(p.id); grew = true; } }

  return (
    <div className="flex">
      <aside className="sticky top-12 hidden h-[calc(100dvh-48px)] w-64 flex-none overflow-y-auto border-r border-line p-2 xl:block" aria-label="Pages">
        <div className="mb-1 flex items-center justify-between px-2 py-1">
          <Link href="/pages" className="text-[13px] font-semibold text-ink-3 hover:text-ink">Pages</Link>
          <Link href={`/pages/new?parent=${pg.id}`} className="btn btn-quiet h-6 w-6 px-0" aria-label="Create a child page"><Plus size={14} /></Link>
        </div>
        <PageTree nodes={build(null)} current={pg.id} />
      </aside>
      <article className="mx-auto w-full max-w-[860px] px-5 py-6 md:px-10">
        <nav aria-label="Breadcrumb" className="mb-3 flex flex-wrap items-center gap-1 text-[13px] text-ink-3">
          <Link href="/pages" className="hover:text-ink hover:underline">Pages</Link>
          {crumbs.map((c) => <span key={c.href} className="flex items-center gap-1"><span aria-hidden>/</span><Link href={c.href!} className="hover:text-ink hover:underline">{c.label}</Link></span>)}
        </nav>
        <PageScreen
          page={{ id: pg.id, number: pg.number, title: pg.title, content: pg.content, parentId: pg.parentId, projectId: pg.projectId, objectiveId: pg.objectiveId }}
          startEditing={sp.edit === "1"}
          canArchive={pg.authorId === me.id || me.role === "admin"}
          versions={versions.map((v) => ({ id: v.id, title: v.title, at: v.createdAt.toISOString(), by: byId.get(v.authorId)?.name ?? "Someone" }))}
          parents={all.filter((p) => !sub.has(p.id)).map((p) => ({ id: p.id, title: p.title }))}
          projects={projects} objectives={objectives.map((o) => ({ id: o.id, title: `${o.quarter} · ${o.title}` }))}
          byline={
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-ink-3">
              <span className="flex items-center gap-1.5"><Avatar user={author} size={18} /> Owned by {author?.name}</span>
              <span>Last updated {pg.updatedAt.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })} by {editor?.name.split(" ")[0]}</span>
              {project && <Link href={`/projects/${project.id}`} className="flex items-center gap-1 hover:text-forest"><FolderKanban size={13} /> {project.name}</Link>}
              {objective && <Link href={`/goals?q=${objective.quarter}`} className="flex items-center gap-1 hover:text-forest"><Target size={13} /> {objective.title}</Link>}
            </p>
          }
        />
        {children.length > 0 && (
          <section className="mt-10" aria-labelledby="child-h">
            <h2 id="child-h" className="mb-2 text-[16px]">Child pages</h2>
            <ul className="grid gap-2 sm:grid-cols-2">
              {children.map((c) => (
                <li key={c.id}><Link href={`/pages/${c.number}`} className="flex items-center gap-2 rounded-md border border-line px-3 py-2.5 hover:bg-paper"><FileText size={15} className="text-forest" />{c.title}</Link></li>
              ))}
            </ul>
          </section>
        )}
        <div className="mt-10 border-t border-line pt-6">
          <Attachments parentType="page" parentId={pg.id}
            items={files.map((a) => ({ id: a.id, url: a.url, name: a.name, contentType: a.contentType, size: a.size, by: byId.get(a.uploaderId)?.name.split(" ")[0], canDelete: a.uploaderId === me.id || me.role === "admin" }))} />
          <div className="mt-8">
            <Thread parentType="page" parentId={pg.id} me={me} team={team.filter((u) => u.id !== me.id && u.active)}
              items={comments.map((c) => ({ id: c.id, body: c.body, createdAt: c.createdAt.toISOString(), author: byId.get(c.authorId), mine: c.authorId === me.id, canDelete: c.authorId === me.id || me.role === "admin" }))} />
          </div>
        </div>
      </article>
    </div>
  );
}
