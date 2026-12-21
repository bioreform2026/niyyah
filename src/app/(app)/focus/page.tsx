import { requireUser } from "@/lib/auth";
import { getToday } from "@/lib/queries";
import { currentBlockId, dayBlocks, fmtTime } from "@/lib/time";
import { FocusMode } from "@/components/focus-mode";

export const metadata = { title: "Focus" };

/** Sakinah: the part of the day you're in, one task at a time. */
export default async function FocusPage() {
  const me = await requireUser();
  const d = await getToday(me);
  const blocks = dayBlocks(me, d.today);
  const cur = currentBlockId(blocks, new Date());
  const i = blocks.findIndex((b) => b.id === cur);
  const next = blocks[i + 1];
  const open = d.myTasks.filter((t) => t.status !== "done");
  const rank = (t: (typeof open)[number]) => (t.block === cur ? 0 : !t.block ? 1 : t.dueDate && t.dueDate < d.today ? 2 : 3);
  const queue = open.filter((t) => t.block === cur || !t.block || (t.dueDate && t.dueDate < d.today))
    .sort((a, b) => rank(a) - rank(b));
  const done = d.myTasks.filter((t) => t.status === "done").length;
  return (
    <FocusMode
      period={me.faithMode ? `After ${blocks[i].label}` : blocks[i].label}
      until={next ? { label: next.label, at: next.start.toISOString(), time: fmtTime(next.start, me.timezone) } : null}
      faith={me.faithMode}
      queue={queue.map((t) => ({ id: t.id, number: t.number, title: t.title, note: t.description ? t.description.replace(/<[^>]+>/g, " ").slice(0, 160) : null, late: !!t.dueDate && t.dueDate < d.today, block: t.block, niyyah: t.niyyah }))}
      doneToday={done} totalToday={done + open.length} />
  );
}
