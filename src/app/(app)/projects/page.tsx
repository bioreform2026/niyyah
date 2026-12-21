import { SectionTabs } from "@/components/section-tabs";
import { FolderKanban } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { RestoreProject } from "@/components/archive-client";
import { asc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { getTeam } from "@/lib/queries";
import { prettyDate, todayIn } from "@/lib/time";
import { Avatar, Empty, Lozenge, ProgressBar } from "@/components/ui";
import { PageHeader } from "@/components/page-header";
import { NewProject } from "@/components/project-client";

export const metadata = { title: "Projects" };
const STATUS = { active: ["inprogress", "Active"], paused: ["moved", "Paused"], done: ["success", "Done"] } as const;

export default async function ProjectsPage() {
  const me = await requireUser();
  const T = schema.tasks;
  const [rows, team, counts, archived] = await Promise.all([
    db.select().from(schema.projects).where(eq(schema.projects.archived, false)).orderBy(asc(schema.projects.name)),
    getTeam(),
    db.select({ id: T.projectId, total: sql<number>`count(*)`.mapWith(Number), done: sql<number>`count(*) filter (where ${T.status} = 'done')`.mapWith(Number) }).from(T).groupBy(T.projectId),
    db.select({ id: schema.projects.id, name: schema.projects.name }).from(schema.projects).where(eq(schema.projects.archived, true)).orderBy(asc(schema.projects.name)),
  ]);
  const byId = new Map(team.map((u) => [u.id, u]));
  const c = new Map(counts.map((x) => [x.id, x]));
  const today = todayIn(me.timezone);
  return (
    <div className="mx-auto max-w-[1160px] px-5 py-6 md:px-10 md:py-10">
      <SectionTabs section="tasks" current="/projects" />
      <PageHeader hideTitle title="Projects" icon={<FolderKanban />} tone="green" sub="Big pieces of work, like the Kothur move or the UAE launch, with one person leading each."
        guide={{ id: "projects", scene: "projects", steps: [
          { title: "Create the project", text: "Name it, pick a lead and a target date." },
          { title: "File work under it", text: "Type #project when adding a task, or pick it from the task's details." },
          { title: "Watch it move", text: "The bar fills as its tasks finish. The lead sees what's stuck." },
        ] }}
        actions={<Suspense><NewProject team={team} meId={me.id} /></Suspense>} />
      {!rows.length ? <Empty scene="projects" title="No projects yet">Create one for each big piece of work, like the Kothur move or the UAE launch.</Empty> : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left">
            <thead><tr className="border-b-2 border-line text-[13px] font-semibold text-ink-3">
              <th className="px-2 py-2">Name</th><th className="px-2 py-2">Lead</th><th className="px-2 py-2">Status</th><th className="w-48 px-2 py-2">Progress</th><th className="px-2 py-2">Target</th>
            </tr></thead>
            <tbody>
              {rows.map((p) => {
                const x = c.get(p.id) ?? { total: 0, done: 0 };
                const [tone, label] = STATUS[p.status as keyof typeof STATUS] ?? STATUS.active;
                return (
                  <tr key={p.id} className="border-b border-line hover:bg-paper">
                    <td className="px-2 py-2.5"><Link href={`/projects/${p.id}`} className="flex items-center gap-2.5 font-medium text-forest hover:underline"><span className="h-5 w-5 flex-none rounded-sm" style={{ background: p.color }} />{p.name}</Link></td>
                    <td className="px-2 py-2.5"><span className="flex items-center gap-2"><Avatar user={byId.get(p.leadId)} size={22} />{byId.get(p.leadId)?.name.split(" ")[0]}</span></td>
                    <td className="px-2 py-2.5"><Lozenge tone={tone}>{label}</Lozenge></td>
                    <td className="px-2 py-2.5"><div className="flex items-center gap-2"><div className="flex-1"><ProgressBar value={x.total ? x.done / x.total : 0} /></div><span className="w-14 text-right text-[13px] text-ink-3">{x.done}/{x.total}</span></div></td>
                    <td className={`px-2 py-2.5 ${p.targetDate && p.targetDate < today && p.status !== "done" ? "font-medium text-urgent" : "text-ink-2"}`}>{p.targetDate ? prettyDate(p.targetDate, today) : "None"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {archived.length > 0 && (
        <details className="mt-8">
          <summary className="cursor-pointer text-ink-2 hover:text-ink">Archived projects ({archived.length})</summary>
          <ul className="mt-2 divide-y divide-line rounded-md border border-line">
            {archived.map((a) => <li key={a.id} className="flex items-center gap-3 px-3 py-2"><span className="min-w-0 flex-1 truncate">{a.name}</span><RestoreProject id={a.id} /></li>)}
          </ul>
        </details>
      )}
    </div>
  );
}
