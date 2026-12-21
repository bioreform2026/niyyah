"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { BookOpen, Moon, Sparkles, HandCoins, GraduationCap, HeartPulse, Hammer } from "lucide-react";
import { createGoalFromTemplate } from "@/lib/actions";
import { GOAL_TEMPLATES } from "@/lib/goal-templates";
import { toast } from "./ui";

const ICON: Record<string, typeof BookOpen> = { quran: BookOpen, salah: Moon, adhkar: Sparkles, sadaqah: HandCoins, ilm: GraduationCap, health: HeartPulse, skill: Hammer };

/** One-tap personal goals. The faith ones only show with salah features turned on. */
export function GoalTemplates({ quarter, faith }: { quarter: string; faith: boolean }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  const list = GOAL_TEMPLATES.filter((t) => faith || !t.faith);
  return (
    <section className="mb-12" aria-labelledby="tpl-h">
      <h2 id="tpl-h" className="text-[19px] font-semibold tracking-[-0.02em]">Start from a template</h2>
      <p className="mb-4 text-ink-3">Personal goals stay private to you. Tap one to add it; change any number after.</p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((t) => {
          const Icon = ICON[t.key] ?? BookOpen;
          return (
            <button key={t.key} disabled={pending} className="flex items-start gap-3 rounded-[14px] bg-surface-2 p-4 text-left transition-colors hover:bg-surface-3"
              onClick={() => start(async () => { await createGoalFromTemplate(t.key, quarter); toast({ text: `Added “${t.title}”` }); router.refresh(); })}>
              <Icon size={20} className="mt-0.5 flex-none text-ink-2" />
              <span><span className="block font-semibold">{t.title}</span><span className="block text-[14px] text-ink-3">{t.blurb}</span></span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
