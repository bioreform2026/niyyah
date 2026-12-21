import Link from "next/link";
import { asc, desc, eq } from "drizzle-orm";
import { FileText, Plus } from "lucide-react";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { getTeam } from "@/lib/queries";
import { Avatar, Empty } from "@/components/ui";
import { PageHeader } from "@/components/page-header";
import { PageTree, type TreeNode } from "@/components/page-tree";
import { RestorePage } from "@/components/archive-client";

export const metadata = { title: "Pages" };

export default async function PagesIndex() {
  const me = await requireUser();
  const [rows, team, archived] = await Promise.all([
    db.select({ id: schema.pages.id, number: schema.pages.number, title: schema.pages.title, parentId: schema.pages.parentId, updatedAt: schema.pages.updatedAt, updatedById: schema.pages.updatedById })
      .from(schema.pages).where(eq(schema.pages.archived, false)).orderBy(asc(schema.pages.position), asc(schema.pages.createdAt)),
    getTeam(true),
    db.select({ id: schema.pages.id, title: schema.pages.title, updatedAt: schema.pages.updatedAt }).from(schema.pages).where(eq(schema.pages.archived, true)).orderBy(desc(schema.pages.updatedAt)).limit(50),
  ]);
  const byId = new Map(team.map((u) => [u.id, u]));
  const ids = new Set(rows.map((r) => r.id));
  const build = (parent: string | null): TreeNode[] => rows
    .filter((r) => (parent ? r.parentId === parent : !r.parentId || !ids.has(r.parentId)))
    .map((r) => ({ id: r.id, number: r.number, title: r.title, children: build(r.id) }));
  const tree = build(null);
  const recent = [...rows].sort((a, b) => +b.updatedAt - +a.updatedAt).slice(0, 8);

  return (
    <div className="mx-auto max-w-[1160px] px-5 py-6 md:px-10 md:py-10">
      <PageHeader title="Docs" icon={<FileText />} tone="teal" sub="Plans, SOPs, meeting notes and decisions, in one place, so nothing lives only in someone's head."
        guide={{ id: "pages", scene: "pages", steps: [
          { title: "Start from a template", text: "Meeting notes, SOP, project plan or decision log. Or a blank page." },
          { title: "Nest and link", text: "Put pages under a parent page, a project or an objective, so people find them where the work is." },
          { title: "Never lose a version", text: "Every save keeps a version. Restore any of them from the page's history." },
        ] }}
        actions={<Link href="/pages/new" className="btn btn-line"><Plus size={16} /> Create page</Link>} />
      {!rows.length ? (
        <Empty scene="pages" title="No pages yet">Start with meeting notes, an SOP or a project plan. <Link href="/pages/new" className="text-forest hover:underline">Create a page</Link></Empty>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[1fr_320px]">
          <section aria-labelledby="tree-h">
            <h2 id="tree-h" className="mb-2 text-[16px]">All pages</h2>
            <div className="-mx-2 border-t border-line pt-2"><PageTree nodes={tree} /></div>
          </section>
          <aside aria-labelledby="recent-h">
            <h2 id="recent-h" className="mb-2 text-[16px]">Recently updated</h2>
            <ul className="space-y-1">
              {recent.map((r) => (
                <li key={r.id}>
                  <Link href={`/pages/${r.number}`} className="flex items-start gap-2.5 rounded-sm px-2 py-2 hover:bg-line-2">
                    <FileText size={16} className="mt-0.5 flex-none text-forest" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{r.title}</span>
                      <span className="flex items-center gap-1.5 text-[13px] text-ink-3"><Avatar user={byId.get(r.updatedById)} size={14} />{byId.get(r.updatedById)?.name.split(" ")[0]}, {r.updatedAt.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </aside>
        </div>
      )}
      {archived.length > 0 && (
        <details className="mt-8">
          <summary className="cursor-pointer text-ink-2 hover:text-ink">Archived pages ({archived.length})</summary>
          <ul className="mt-2 divide-y divide-line rounded-md border border-line">
            {archived.map((a) => (
              <li key={a.id} className="flex items-center gap-3 px-3 py-2">
                <span className="min-w-0 flex-1 truncate">{a.title || "Untitled"}</span>
                <span className="text-[12px] text-ink-3">{a.updatedAt.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span>
                <RestorePage id={a.id} canDelete={me.role === "admin"} />
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
