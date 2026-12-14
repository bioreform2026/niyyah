import Link from "next/link";
import clsx from "clsx";
import { requireUser } from "@/lib/auth";
import { getQuarters, getTeam } from "@/lib/queries";
import { goalTree } from "@/lib/goals";
import { quarterElapsed } from "@/lib/okr";
import { GoalsMap } from "@/components/goals-map";

export const metadata = { title: "Goals map" };

export default async function GoalsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const sp = await searchParams;
  const me = await requireUser();
  const { current, all } = await getQuarters(me);
  const quarter = sp.q && /^\d{4}-Q[1-4]$/.test(sp.q) ? sp.q : current;
  const [tree, team] = await Promise.all([goalTree(quarter), getTeam()]);
  return (
    <div className="mx-auto max-w-[960px] px-5 py-7 md:px-8">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[24px] leading-7">Goals map</h1>
          <p className="mt-1 text-ink-2">Every objective, its key results and the work under them. Tick things off here and watch the rings fill.</p>
        </div>
        <div className="flex flex-wrap gap-1">
          {all.map((q) => (
            <Link key={q} href={`/goals?q=${q}`} className={clsx("rounded-sm px-2.5 py-1 text-[13px] font-medium", q === quarter ? "bg-sage text-forest" : "bg-line-2 text-ink-2 hover:text-ink")}>{q.replace("-", " ")}</Link>
          ))}
        </div>
      </header>
      <GoalsMap key={quarter} initial={tree} team={team.map((u) => ({ id: u.id, name: u.name, color: u.color }))} meId={me.id} expected={quarterElapsed(quarter)} quarter={quarter} />
    </div>
  );
}
