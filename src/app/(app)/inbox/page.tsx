import { SectionTabs } from "@/components/section-tabs";
import { Inbox as InboxIcon } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { getTeam } from "@/lib/queries";
import { Avatar, Empty } from "@/components/ui";
import { ClearRead, MarkAll, NotifLink } from "@/components/inbox-client";

export const metadata = { title: "Inbox" };

function ago(d: Date) {
  const s = (Date.now() - d.getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export default async function InboxPage() {
  const me = await requireUser();
  const [rows, team] = await Promise.all([
    db.select().from(schema.notifications).where(eq(schema.notifications.userId, me.id)).orderBy(desc(schema.notifications.createdAt)).limit(100),
    getTeam(true),
  ]);
  const byId = new Map(team.map((u) => [u.id, u]));
  const unread = rows.filter((r) => !r.readAt).length;
  return (
    <div className="mx-auto max-w-[820px] px-5 py-7 md:px-8">
      <SectionTabs section="inbox" current="/inbox" />
      <PageHeader hideTitle title="Inbox" icon={<InboxIcon />} tone="amber"
        sub={unread ? `${unread} new. Everything that needs your attention: assignments, replies, mentions and requests.` : "You're all caught up. Assignments, replies, mentions and requests land here."}
        actions={<>{rows.some((r) => r.readAt) && <ClearRead />}{unread > 0 && <MarkAll />}</>} />
      {!rows.length ? <Empty scene="inbox" title="Nothing here yet">Assignments, replies and update requests show up here.</Empty> : (
        <div className="overflow-hidden rounded-lg border border-line bg-surface">
          {rows.map((n) => (
            <NotifLink key={n.id} id={n.id} href={n.href} unread={!n.readAt}>
              <span className={`h-2 w-2 flex-none rounded-full ${n.readAt ? "bg-transparent" : "bg-forest"}`} aria-label={n.readAt ? undefined : "Unread"} />
              <Avatar user={n.actorId ? byId.get(n.actorId) : null} size={26} />
              <span className={`min-w-0 flex-1 ${n.readAt ? "text-ink-2" : "font-medium"}`}>{n.text}</span>
              <span className="flex-none text-xs text-ink-3">{ago(n.createdAt)}</span>
            </NotifLink>
          ))}
        </div>
      )}
    </div>
  );
}
