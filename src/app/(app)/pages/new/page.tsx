import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/page-header";
import { TemplatePicker } from "@/components/template-picker";
import { TEMPLATES } from "@/lib/templates";

export const metadata = { title: "Create page" };

export default async function NewPage({ searchParams }: { searchParams: Promise<{ parent?: string; project?: string; objective?: string }> }) {
  await requireUser();
  const sp = await searchParams;
  const list = Object.entries(TEMPLATES).map(([key, t]) => ({ key, label: t.label, hint: t.hint }));
  return (
    <div className="mx-auto max-w-[900px] px-5 py-6 md:px-10 md:py-10">
      <PageHeader crumbs={[{ label: "Pages", href: "/pages" }, { label: "Create" }]} title="Create a page" sub="Pick a starting point. You can change everything after." />
      <TemplatePicker templates={list} parentId={sp.parent ?? null} projectId={sp.project ?? null} objectiveId={sp.objective ?? null} />
    </div>
  );
}
