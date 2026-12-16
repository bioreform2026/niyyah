import { SectionTabs } from "@/components/section-tabs";
import { MessagesSquare } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import Link from "next/link";
import { and, desc, eq, ne, or, type SQL } from "drizzle-orm";
import clsx from "clsx";
import { LifeBuoy, MessageSquareMore, Plus } from "lucide-react";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { getTeam } from "@/lib/queries";
import { prettyDate, todayIn } from "@/lib/time";
import { STATUS_LABEL, STATUS_STYLE } from "@/lib/labels";
import { Avatar, ComposeButton, Empty, PriorityIcon } from "@/components/ui";

export const metadata = { title: "Requests" };

const TABS = [["inbox", "For me"], ["sent", "I asked"], ["all", "Everything"]] as const;
export default async function RequestsPage({ searchParams }: { searchParams: Promise<{ tab?: string; closed?: string }> }) {
  const sp = await searchParams;
  const me = await requireUser();
  const tab = TABS.some(([t]) => t === sp.tab) ? sp.tab! : "inbox";
  const showClosed = sp.closed === "1";
  const today = todayIn(me.timezone);
  const team = await getTeam(true);
  const byId = new Map(team.map((u) => [u.id, u]));

  const w: SQL[] = [];
  if (tab === "inbox") w.push(eq(schema.requests.toId, me.id));
  if (tab === "sent") w.push(eq(schema.requests.fromId, me.id));
  if (tab === "all" && me.role !== "admin") w.push(or(eq(schema.requests.toId, me.id), eq(schema.requests.fromId, me.id))!);
  if (!showClosed) w.push(ne(schema.requests.status, "closed"));
  const rows = await db.select().from(schema.requests).where(and(...w)).orderBy(desc(schema.requests.updatedAt)).limit(300);

  return (
    <div className="mx-auto max-w-[1080px] px-5 py-7 md:px-8">
      <SectionTabs section="inbox" current="/requests" />
      <PageHeader hideTitle title="Requests" icon={<MessagesSquare />} tone="teal"
        sub="Ask someone for an update or raise a ticket, instead of chasing on WhatsApp. Replies land here and in their inbox."
        guide={{ id: "requests", scene: "requests", steps: [
          { title: "Ask, don't chase", text: "“Ask for update” sends a question to one person, with a due date if it matters." },
          { title: "They reply here", text: "Their answer shows up in your inbox and on Today, under “Replied”." },
          { title: "Turn it into work", text: "If a request needs doing, make it a task with one tap. Close it when you're satisfied." },
        ] }}
        actions={<>
          <ComposeButton kind="request" defaults={{ reqType: "ticket" }} className="btn btn-line"><LifeBuoy size={15} /> Raise ticket</ComposeButton>
          <ComposeButton kind="request" defaults={{ reqType: "update" }} className="btn btn-primary"><Plus size={15} /> Ask for update</ComposeButton>
        </>} />
      <div className="mb-4 flex items-center gap-2">
        <div className="flex gap-5 border-b-2 border-line" role="tablist">
          {TABS.map(([t, l]) => (
            <Link key={t} href={`/requests?tab=${t}${showClosed ? "&closed=1" : ""}`} aria-current={tab === t ? "page" : undefined}
              className={clsx("-mb-0.5 border-b-2 pb-2 font-medium", tab === t ? "border-forest text-forest" : "border-transparent text-ink-2 hover:text-ink")}>{l}</Link>
          ))}
        </div>
        <Link href={`/requests?tab=${tab}${showClosed ? "" : "&closed=1"}`} className="ml-auto text-[13px] text-ink-3 hover:text-ink">{showClosed ? "Hide closed" : "Show closed"}</Link>
      </div>
      {!rows.length ? (
        <Empty scene="requests" title={tab === "inbox" ? "No one is waiting on you." : "No open requests."}>Press <kbd>U</kbd> to ask someone for an update.</Empty>
      ) : (
        <div className="overflow-hidden rounded-lg border border-line bg-surface">
          {rows.map((r) => {
            const other = byId.get(tab === "inbox" ? r.fromId : r.toId);
            return (
              <Link key={r.id} href={`/requests/${r.number}`} className="flex items-center gap-3 border-b border-line-2 px-4 py-3 last:border-0 hover:bg-line-2/60">
                {r.type === "ticket" ? <LifeBuoy size={16} className="flex-none text-ink-3" aria-label="Ticket" /> : <MessageSquareMore size={16} className="flex-none text-ink-3" aria-label="Update request" />}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{r.title}</p>
                  <p className="text-xs text-ink-3">RQ-{r.number}, {byId.get(r.fromId)?.name.split(" ")[0]} to {byId.get(r.toId)?.name.split(" ")[0]}{r.dueDate && `, needed ${prettyDate(r.dueDate, today).toLowerCase()}`}</p>
                </div>
                {r.priority !== "normal" && <PriorityIcon p={r.priority} />}
                <span className={STATUS_STYLE[r.status]}>{STATUS_LABEL[r.status]}</span>
                <Avatar user={other} size={24} />
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
