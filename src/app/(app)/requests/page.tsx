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
      <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-semibold">Requests</h1>
          <p className="text-ink-2">Ask someone for an update or raise a ticket. Replies land here and in their inbox.</p>
        </div>
        <div className="flex gap-2">
          <ComposeButton kind="request" defaults={{ reqType: "ticket" }} className="btn btn-line"><LifeBuoy size={15} /> Raise ticket</ComposeButton>
          <ComposeButton kind="request" defaults={{ reqType: "update" }} className="btn btn-primary"><Plus size={15} /> Ask for update</ComposeButton>
        </div>
      </header>
      <div className="mb-4 flex items-center gap-2">
        <div className="flex rounded-md border border-line bg-surface p-0.5">
          {TABS.map(([t, l]) => (
            <Link key={t} href={`/requests?tab=${t}${showClosed ? "&closed=1" : ""}`} aria-current={tab === t ? "page" : undefined}
              className={clsx("rounded px-3 py-1 text-[13px]", tab === t ? "bg-forest text-white" : "text-ink-2 hover:bg-line-2")}>{l}</Link>
          ))}
        </div>
        <Link href={`/requests?tab=${tab}${showClosed ? "" : "&closed=1"}`} className="ml-auto text-[13px] text-ink-3 hover:text-ink">{showClosed ? "Hide closed" : "Show closed"}</Link>
      </div>
      {!rows.length ? (
        <Empty title={tab === "inbox" ? "No one is waiting on you." : "No open requests."}>Press <kbd>U</kbd> to ask someone for an update.</Empty>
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
                <span className={clsx("rounded px-2 text-xs font-medium leading-6", STATUS_STYLE[r.status])}>{STATUS_LABEL[r.status]}</span>
                <Avatar user={other} size={24} />
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
