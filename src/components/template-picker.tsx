"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock, ClipboardList, FilePlus2, Gavel, ListOrdered, Map } from "lucide-react";
import { createPage } from "@/lib/actions";

const ICONS: Record<string, typeof FilePlus2> = { blank: FilePlus2, meeting: CalendarClock, decision: Gavel, weekly: ClipboardList, sop: ListOrdered, project: Map };
const uuid = (v: string | null) => (v && /^[0-9a-f-]{36}$/.test(v) ? v : null);

export function TemplatePicker({ templates, parentId, projectId, objectiveId }: { templates: { key: string; label: string; hint: string }[]; parentId: string | null; projectId: string | null; objectiveId: string | null }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [picked, setPicked] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  return (
    <>
      {err && <p className="mb-3 text-urgent" role="alert">{err}</p>}
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {templates.map((t) => {
          const Icon = ICONS[t.key] ?? FilePlus2;
          return (
            <li key={t.key}>
              <button disabled={pending} onClick={() => { setPicked(t.key); start(async () => {
                try {
                  const r = await createPage({ template: t.key, parentId: uuid(parentId), projectId: uuid(projectId), objectiveId: uuid(objectiveId) });
                  router.push(`/pages/${r.number}?edit=1`);
                } catch { setErr("The page wasn't created. Try again."); setPicked(null); }
              }); }}
                className="flex h-full w-full items-start gap-3 rounded-lg border border-line p-4 text-left shadow-[var(--shadow-raised)] transition-colors hover:bg-paper disabled:opacity-60">
                <span className="grid h-9 w-9 flex-none place-items-center rounded-md bg-sage text-forest"><Icon size={18} /></span>
                <span>
                  <span className="block font-semibold">{picked === t.key ? "Creating…" : t.label}</span>
                  <span className="block text-ink-2">{t.hint}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}
