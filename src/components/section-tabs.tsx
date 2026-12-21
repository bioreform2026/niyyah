import Link from "next/link";
import clsx from "clsx";

const SECTIONS = {
  tasks: [["/tasks", "Tasks"], ["/projects", "Projects"], ["/calendar", "Calendar"]],
  goals: [["/goals", "Goals"], ["/review", "Weekly review"]],
  inbox: [["/inbox", "Updates"], ["/requests", "Requests"]],
} as const;

/** The views inside one section, so related screens sit together instead of crowding the sidebar. */
const TITLES = { tasks: "Tasks", goals: "Goals", inbox: "Inbox" } as const;

/** Every section page starts the same way: the section's name as the title, its views as tabs under it. */
export function SectionTabs({ section, current }: { section: keyof typeof SECTIONS; current: string }) {
  return (
    <div className="mb-2">
      <h1 className="text-[26px] font-semibold leading-8 tracking-[-0.02em] md:text-[30px] md:leading-9">{TITLES[section]}</h1>
      <nav aria-label="Views" className="-mx-1 mt-3 flex gap-1 overflow-x-auto border-b border-line px-1 [&::-webkit-scrollbar]:hidden">
        {SECTIONS[section].map(([href, label]) => (
          <Link key={href} href={href} aria-current={href === current ? "page" : undefined}
            className={clsx("-mb-px flex min-h-11 items-center whitespace-nowrap border-b-2 px-3 text-[15px] transition-colors",
              href === current ? "border-sky-deep font-semibold text-ink" : "border-transparent text-ink-2 hover:text-ink")}>
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
