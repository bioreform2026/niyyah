"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { Lock, Users } from "lucide-react";

/**
 * Team goals and personal goals are two separate views with separate numbers.
 * Everyone switches between the team's and their own; admins can also open one person's.
 */
export function GoalScope({ base, quarter, view, people }: { base: string; quarter: string; view: string; people?: { id: string; name: string }[] }) {
  const router = useRouter();
  const href = (v: string) => `${base}?q=${quarter}&view=${v}`;
  const someone = people?.find((p) => p.id === view);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="inline-flex rounded-lg bg-[#17231E0D] p-1" role="tablist" aria-label="Whose goals">
        <Link role="tab" aria-selected={view === "team"} href={href("team")}
          className={clsx("flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[14px] font-medium", view === "team" ? "bg-surface text-ink shadow-[var(--shadow-raised)]" : "text-ink-2 hover:text-ink")}>
          <Users size={15} /> Team goals
        </Link>
        <Link role="tab" aria-selected={view === "mine"} href={href("mine")}
          className={clsx("flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[14px] font-medium", view === "mine" ? "bg-surface text-ink shadow-[var(--shadow-raised)]" : "text-ink-2 hover:text-ink")}>
          <Lock size={14} /> My goals
        </Link>
      </div>
      {people && people.length > 0 && (
        <select aria-label="See someone's personal goals" className="field h-9 w-auto py-0 text-[14px]" value={someone ? someone.id : ""}
          onChange={(e) => e.target.value && router.push(href(e.target.value))}>
          <option value="">Someone's personal goals…</option>
          {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      )}
    </div>
  );
}
