import { requireUser } from "@/lib/auth";
import { getKrOptions, getProjects, getTeam, openRequestCount, unreadCount } from "@/lib/queries";
import { addDays, dayBlocks, todayIn } from "@/lib/time";
import { AppShell } from "@/components/shell";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await requireUser();
  const today = todayIn(me.timezone);
  const [team, krs, projects, inbox, reqs] = await Promise.all([getTeam(), getKrOptions(), getProjects(), unreadCount(me.id), openRequestCount(me.id)]);
  const prayers = me.faithMode
    ? [...dayBlocks(me, today), ...dayBlocks(me, addDays(today, 1))].map((b) => ({ name: b.label, at: b.start.toISOString() }))
    : [];
  return (
    <AppShell
      me={{ id: me.id, name: me.name, color: me.color, role: me.role, faithMode: me.faithMode, today }}
      team={team} krs={krs} projects={projects} counts={{ inbox, requests: reqs }} prayers={prayers} tz={me.timezone}>
      {children}
    </AppShell>
  );
}
