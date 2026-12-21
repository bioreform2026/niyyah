import { SectionTabs } from "@/components/section-tabs";
import { Orbit } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import Link from "next/link";
import clsx from "clsx";
import { requireUser } from "@/lib/auth";
import { getQuarters, getTeam } from "@/lib/queries";
import { goalTree } from "@/lib/goals";
import { okrView, viewParam, viewWhere } from "@/lib/okr-view";
import { GoalScope } from "@/components/goal-scope";
import { quarterElapsed } from "@/lib/okr";
import { GoalsMap } from "@/components/goals-map";

export const metadata = { title: "Goals map" };

export default async function GoalsPage({ searchParams }: { searchParams: Promise<{ q?: string; view?: string }> }) {
  const sp = await searchParams;
  const me = await requireUser();
  const { current, all } = await getQuarters(me);
  const quarter = sp.q && /^\d{4}-Q[1-4]$/.test(sp.q) ? sp.q : current;
  const team = await getTeam();
  const view = okrView(me, team, sp.view);
  const tree = await goalTree(quarter, viewWhere(view));
  const v = viewParam(view);
  return (
    <div className="mx-auto max-w-[960px] px-5 py-7 md:px-8">
      <SectionTabs section="goals" current="/goals" />
      <PageHeader hideTitle title="Goals map" icon={<Orbit />} tone="indigo"
        sub="Every objective, the key results that prove it, and the work under them. Tick things off here and watch the rings fill."
        guide={{ id: "goals", scene: "goals", steps: [
          { title: "Objective", text: "What we want this quarter, in plain words. “Close the ₹1.5 crore round.”" },
          { title: "Key results", text: "How we'll know. Numbers we check in on, or a set of tasks that must get done." },
          { title: "Work", text: "Link tasks to a key result when you add them. As they and their sub-tasks finish, every ring above fills." },
        ] }}
        actions={<div className="flex flex-wrap gap-1">
          {all.map((q) => (
            <Link key={q} href={`/goals?q=${q}&view=${v}`} className={clsx("rounded-full px-3 py-1 text-[13px] font-medium", q === quarter ? "bg-sage text-forest" : "bg-surface text-ink-2 shadow-[var(--shadow-raised)] hover:text-ink")}>{q.replace("-", " ")}</Link>
          ))}
        </div>} />
      <div className="mb-5"><GoalScope base="/goals" quarter={quarter} view={v} people={me.role === "admin" ? team.filter((u) => u.id !== me.id).map((u) => ({ id: u.id, name: u.name })) : undefined} /></div>
      <GoalsMap key={`${quarter}-${v}`} initial={tree} scopeLabel={view.scope === "team" ? "Team" : view.mine ? "Your personal goals" : `${view.ownerName.split(" ")[0]}'s personal goals`} personal={view.scope === "personal"} team={team.map((u) => ({ id: u.id, name: u.name, color: u.color }))} meId={me.id} expected={quarterElapsed(quarter)} quarter={quarter} />
    </div>
  );
}
