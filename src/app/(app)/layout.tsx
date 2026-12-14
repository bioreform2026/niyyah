import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getSetting } from "@/lib/settings";
import { getKrOptions, getProjects, getTeam, openRequestCount, unreadCount } from "@/lib/queries";
import { addDays, dayBlocks, todayIn } from "@/lib/time";
import { AppShell } from "@/components/shell";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await requireUser();
  const today = todayIn(me.timezone);
  const [team, krs, projects, inbox, reqs, requireMfa] = await Promise.all([getTeam(), getKrOptions(), getProjects(), unreadCount(me.id), openRequestCount(me.id), me.mfaEnabledAt ? false : getSetting("requireMfa")]);
  if (requireMfa) redirect("/secure");
  const prayers = me.faithMode
    ? [...dayBlocks(me, today), ...dayBlocks(me, addDays(today, 1))].map((b) => ({ name: b.label, at: b.start.toISOString() }))
    : [];
  return (
    <AppShell
      me={{ id: me.id, name: me.name, color: me.color, role: me.role, faithMode: me.faithMode, today, timezone: me.timezone }}
      team={team} krs={krs} projects={projects} counts={{ inbox, requests: reqs }} prayers={prayers} tz={me.timezone}>
      {children}
    </AppShell>
  );
}
