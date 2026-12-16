import Link from "next/link";
import clsx from "clsx";
import { GuideToggle, type GuideStep } from "./guide";
import type { Scene } from "./illustrations";

export type Tone = "green" | "amber" | "indigo" | "teal" | "rose" | "slate";
export const TONES: Record<Tone, { bg: string; fg: string }> = {
  green: { bg: "#E1F3EC", fg: "#0B7A5E" },
  amber: { bg: "#FCF0DC", fg: "#B26B00" },
  indigo: { bg: "#ECEDFB", fg: "#4B4FB8" },
  teal: { bg: "#E0F1F6", fg: "#1F7A99" },
  rose: { bg: "#FBE7EF", fg: "#B5446E" },
  slate: { bg: "#EBEFED", fg: "#46544E" },
};

/**
 * Every screen opens the same way: where you are, what this screen is for, the one main action,
 * and, the first time (or on request), three steps that explain how it works.
 */
export function PageHeader({ crumbs, title, sub, actions, icon, tone = "green", guide, hideTitle }: {
  crumbs?: { label: string; href?: string }[];
  title: React.ReactNode; sub?: React.ReactNode; actions?: React.ReactNode;
  icon?: React.ReactNode; tone?: Tone;
  guide?: { id: string; scene: Scene; steps: GuideStep[] };
  /** the section tabs above already name the page */
  hideTitle?: boolean;
}) {
  const t = TONES[tone];
  return (
    <header className="mb-6">
      {crumbs && crumbs.length > 0 && (
        <nav aria-label="Breadcrumb" className="mb-2 flex flex-wrap items-center gap-1 text-[13px] text-ink-3">
          {crumbs.map((c, i) => (
            <span key={i} className="flex items-center gap-1">
              {c.href ? <Link href={c.href} className="hover:text-ink hover:underline">{c.label}</Link> : <span>{c.label}</span>}
              {i < crumbs.length - 1 && <span aria-hidden className="px-0.5">/</span>}
            </span>
          ))}
        </nav>
      )}
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="flex min-w-0 items-start gap-3.5">
          {icon && !hideTitle && <span className="mt-0.5 grid h-9 w-9 flex-none place-items-center rounded-lg [&_svg]:h-[19px] [&_svg]:w-[19px]" style={{ background: t.bg, color: t.fg }} aria-hidden>{icon}</span>}
          <div className="min-w-0">
            <h1 className={hideTitle ? "sr-only" : "text-[24px] leading-8"}>{title}</h1>
            {sub && <div className="mt-0.5 max-w-[68ch] text-ink-2">{sub}</div>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {guide && <GuideToggle id={guide.id} steps={guide.steps} />}
          {actions}
        </div>
      </div>
    </header>
  );
}
