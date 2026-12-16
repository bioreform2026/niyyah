import Link from "next/link";
import clsx from "clsx";

const SECTIONS = {
  tasks: [["/tasks", "Tasks"], ["/projects", "Projects"], ["/calendar", "Calendar"]],
  goals: [["/goals", "Goals map"], ["/okrs", "OKRs"], ["/review", "Weekly review"]],
  inbox: [["/inbox", "Updates"], ["/requests", "Requests"]],
} as const;

/** The views inside one section, so related screens sit together instead of crowding the sidebar. */
export function SectionTabs({ section, current }: { section: keyof typeof SECTIONS; current: string }) {
  return (
    <nav aria-label="Views" className="-mx-1 mb-1 flex items-baseline gap-5 overflow-x-auto px-1 [&::-webkit-scrollbar]:hidden">
      {SECTIONS[section].map(([href, label]) => (
        <Link key={href} href={href} aria-current={href === current ? "page" : undefined}
          className={clsx("whitespace-nowrap text-[22px] font-semibold leading-9 tracking-[-0.015em] transition-colors md:text-[26px]",
            href === current ? "text-ink" : "text-ink-3/60 hover:text-ink-2")}>
          {label}
        </Link>
      ))}
    </nav>
  );
}
