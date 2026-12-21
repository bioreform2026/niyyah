import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getSetting } from "@/lib/settings";
import { getKrOptions, getProjects, getTeam, openRequestCount, unreadCount } from "@/lib/queries";
import { addDays, dayBlocks, todayIn } from "@/lib/time";
import { AppShell } from "@/components/shell";
import { db, schema } from "@/db";
import { and, eq, isNotNull, or } from "drizzle-orm";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await requireUser();
  const today = todayIn(me.timezone);
  const [team, krs, projects, inbox, reqs, requireMfa] = await Promise.all([getTeam(), getKrOptions(), getProjects(), unreadCount(me.id), openRequestCount(me.id), me.mfaEnabledAt ? false : getSetting("requireMfa")]);
  if (requireMfa) redirect("/secure");
  const T = schema.tasks;
  const [timer] = await db.select({ id: T.id, number: T.number, title: T.title, startedAt: T.timerStartedAt }).from(T)
    .where(and(isNotNull(T.timerStartedAt), or(eq(T.assigneeId, me.id), eq(T.creatorId, me.id)))).limit(1);
  // the day's parts (prayer times, or plain morning/afternoon/evening without faith features) drive the colours
  const prayers = [...dayBlocks(me, addDays(today, -1)), ...dayBlocks(me, today), ...dayBlocks(me, addDays(today, 1))]
    .map((b) => ({ id: b.id, name: b.label, at: b.start.toISOString() }));
  return (
    <AppShell
      me={{ id: me.id, name: me.name, color: me.color, role: me.role, faithMode: me.faithMode, today, timezone: me.timezone }}
      team={team} krs={krs} projects={projects} counts={{ inbox, requests: reqs }} prayers={prayers} tz={me.timezone} timer={timer ? { ...timer, startedAt: timer.startedAt!.toISOString() } : null}>
      {children}
    </AppShell>
  );
}
