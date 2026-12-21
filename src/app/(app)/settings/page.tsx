import { PageHeader } from "@/components/page-header";
import Link from "next/link";
import { LookSettings } from "@/components/look-settings";
import { Fragment } from "react";
import { and, desc, eq, gt, isNotNull, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { currentSessionId, requireUser } from "@/lib/auth";
import { getSetting } from "@/lib/settings";
import { Devices, ReminderTimes, RequireMfa, TwoStep, type DeviceRow } from "@/components/security-client";
import { backupStatus } from "@/lib/backup";
import { offsiteName } from "@/lib/offsite";
import { BackupNow, RestoreFile } from "@/components/backup-client";
import { SettingsForm, SignOutEverywhere } from "@/components/settings-client";
import { PushSettings } from "@/components/push-toggle";
import { PhoneApp } from "@/components/app-client";

export const metadata = { title: "Settings" };

const size = (b: number) => (b < 1024 ? `${b} B` : b < 1048576 ? `${Math.round(b / 1024)} KB` : `${(b / 1048576).toFixed(1)} MB`);
const when = (d: Date) => d.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

function deviceName(ua: string | null) {
  if (!ua) return "Unknown device";
  if (ua.startsWith("Niyyah Android")) return "Niyyah app on Android";
  const os = /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iPhone" : /Mac OS X/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : /Linux/.test(ua) ? "Linux" : "Unknown";
  const app = /; wv\)/.test(ua) ? "Niyyah app" : /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Browser";
  return `${app} on ${os}`;
}

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ s?: string }> }) {
  const me = await requireUser();
  const want = (await searchParams).s;
  const admin = me.role === "admin";
  const [status, bin] = admin ? await Promise.all([
    backupStatus(),
    db.select().from(schema.attachments).where(isNotNull(schema.attachments.deletedAt)).orderBy(desc(schema.attachments.deletedAt)).limit(30),
  ]) : [null, []];
  const [sessions, sid, requireMfa] = await Promise.all([
    db.select().from(schema.sessions).where(and(eq(schema.sessions.userId, me.id), isNull(schema.sessions.revokedAt), gt(schema.sessions.lastSeenAt, new Date(Date.now() - 30 * 86400_000)))).orderBy(desc(schema.sessions.lastSeenAt)).limit(20),
    currentSessionId(),
    getSetting("requireMfa"),
  ]);
  const devices: DeviceRow[] = sessions.map((s) => ({ id: s.id, kind: s.kind, label: deviceName(s.userAgent), where: s.ip ? `IP ${s.ip}` : "Unknown network", lastSeen: when(s.lastSeenAt), current: s.id === sid }));
  const lastOk = status?.runs.find((r) => r.ok);
  const lastRun = status?.runs[0];
  const offsiteBad = !!lastOk && lastOk.offsite !== "ok";
  const old = !lastOk || Date.now() - lastOk.createdAt.getTime() > 36 * 3600_000;
  const stale = old || offsiteBad;
  const SECTIONS = [["profile", "Profile"], ["look", "Look and feel"], ["reminders", "Reminders"], ["security", "Sign-in and devices"], ["app", "Phone app"], ["shortcuts", "Shortcuts"], ...(admin ? [["workspace", "Workspace"]] : [])] as const;
  const sec = SECTIONS.some(([k]) => k === want) ? want : "profile";
  const show = (k: string) => sec === k;
  return (
    <div className="mx-auto max-w-[980px] px-5 py-6 md:px-10 md:py-10">
      <PageHeader title="Settings" sub={<>Signed in as {me.email}.</>} />
      <div className="grid gap-6 md:grid-cols-[200px_minmax(0,1fr)]">
      <nav aria-label="Settings sections" className="-mx-1 flex gap-1 overflow-x-auto px-1 md:mx-0 md:flex-col md:px-0 [&::-webkit-scrollbar]:hidden">
        {SECTIONS.map(([k, l]) => (
          <Link key={k} href={`/settings?s=${k}`} aria-current={sec === k ? "page" : undefined}
            className={`flex min-h-10 flex-none items-center whitespace-nowrap rounded-md px-3 text-[15px] ${sec === k ? "bg-sky font-semibold text-sky-ink" : "text-ink-2 hover:bg-line-2"}`}>{l}</Link>
        ))}
      </nav>
      <div className="min-w-0 max-w-[620px] [&>section:first-child]:mt-0">
      {show("profile") && <SettingsForm name={me.name} city={me.city} madhab={me.madhab} faith={me.faithMode} />}
      {show("look") && (
        <section className="mt-6 rounded-lg border border-line bg-surface p-5">
          <h2 className="mb-1 text-[16px]">Colours through the day</h2>
          <p className="mb-4 text-ink-2">Niyyah takes the colour of the part of the day you're in: blue at Fajr, green through the day, amber after Asr, rose at Maghrib, and night after Isha. Changes save as you make them, on this device.</p>
          <LookSettings />
        </section>
      )}
      {show("workspace") && admin && status && (
        <section className="mt-6 rounded-lg border border-line bg-surface p-5" aria-labelledby="bk-h">
          <h2 id="bk-h" className="mb-1 text-[16px]">Backups</h2>
          <p className="mb-3 text-ink-2">Every night at 3:00 am the whole database is backed up, encrypted, to Vercel and to a locked {offsiteName()} bucket that nothing can delete for 90 days. A separate GitHub job makes its own full database dump at 4:00 am and tests a restore every Sunday. Deleted files wait 30 days in the bin below.</p>
          <div className={`mb-3 rounded-md px-3 py-2.5 ${stale ? "bg-urgent-soft" : "bg-success-soft"}`}>
            {lastOk
              ? <p><b className="font-semibold">Last backup: {when(lastOk.createdAt)}</b>, {size(lastOk.bytes)}, {lastOk.rows.toLocaleString("en-IN")} records{lastOk.files ? `, ${lastOk.files} new file copies` : ""}.</p>
              : <p><b className="font-semibold">No backup has run yet.</b> Use Back up now to make the first one.</p>}
            {lastOk && (
              <p className="mt-1">Off-site copy in {offsiteName()}: {lastOk.offsite === "ok" ? <b className="font-semibold text-success">uploaded and verified</b>
                : lastOk.offsite === "off" || !lastOk.offsite ? <b className="font-semibold text-urgent">not set up yet</b>
                : <b className="font-semibold text-urgent">failed: {lastOk.offsite}</b>}</p>
            )}
            {lastRun && !lastRun.ok && <p className="mt-1 text-urgent">The latest attempt failed: {lastRun.error}</p>}
            {old && lastOk && <p className="mt-1 text-urgent">That's more than a day and a half ago. Check that the nightly job is running.</p>}
          </div>
          <BackupNow />
          <details className="mt-4">
            <summary className="cursor-pointer text-ink-2 hover:text-ink">Download a copy ({status.daily.length} daily, {status.monthly.length} monthly)</summary>
            <p className="mt-2 text-[13px] text-ink-3">Downloads are decrypted .json.gz files, useful for a restore or an extra copy you keep yourself.</p>
            <ul className="mt-2 divide-y divide-line rounded-md border border-line">
              {[...status.monthly.map((f) => ({ ...f, kind: "Monthly" })), ...status.daily.map((f) => ({ ...f, kind: "Daily" }))].map((f) => (
                <li key={f.pathname} className="flex items-center gap-3 px-3 py-2 text-[13px]">
                  <span className={`lozenge ${f.kind === "Monthly" ? "lz-new" : "lz-default"}`}>{f.kind}</span>
                  <span className="flex-1">{f.pathname.split("/").pop()?.replace(".nyb", "")}</span>
                  <span className="text-ink-3">{size(f.size)}</span>
                  <a className="text-forest hover:underline" href={`/api/backups?path=${encodeURIComponent(f.pathname)}`}>Download</a>
                </li>
              ))}
            </ul>
          </details>
          {bin.length > 0 && (
            <details className="mt-3">
              <summary className="cursor-pointer text-ink-2 hover:text-ink">Deleted files bin ({bin.length})</summary>
              <ul className="mt-2 divide-y divide-line rounded-md border border-line">
                {bin.map((a) => (
                  <li key={a.id} className="flex items-center gap-3 px-3 py-2 text-[13px]">
                    <span className="flex-1 truncate">{a.name}</span>
                    <span className="text-ink-3">deleted {when(a.deletedAt!)}</span>
                    <RestoreFile id={a.id} />
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>
      )}
      {show("security") && <>
      <section className="mt-6 rounded-lg border border-line bg-surface p-5" aria-labelledby="sec-h">
        <h2 id="sec-h" className="mb-3 text-[16px]">Two-step sign-in</h2>
        <TwoStep enabled={!!me.mfaEnabledAt} since={me.mfaEnabledAt ? when(me.mfaEnabledAt) : null} codesLeft={me.mfaRecovery.length} required={requireMfa} />
      </section>
      <section className="mt-6 rounded-lg border border-line bg-surface p-5" aria-labelledby="dev-h">
        <h2 id="dev-h" className="mb-1 text-[16px]">Where you're signed in</h2>
        <p className="mb-3 text-ink-2">Sign out anything you don't recognise. Devices unused for 14 days sign out by themselves.</p>
        <Devices rows={devices} />
        <div className="mt-3"><SignOutEverywhere /></div>
      </section>
      </>}
      {show("reminders") && <>
      <section className="mt-6 rounded-lg border border-line bg-surface p-5" aria-labelledby="rem-h">
        <h2 id="rem-h" className="mb-1 text-[16px]">Reminders</h2>
        <p className="mb-3 text-ink-2">The phone app reminds you at a task's time, after each part of the day, and at these two moments.</p>
        <ReminderTimes morning={me.morningAt} evening={me.eveningAt} faith={me.faithMode} />
      </section>
      <section className="mt-6 rounded-lg border border-line bg-surface p-5">
        <h2 className="mb-1 text-[16px]">Notifications</h2>
        <p className="mb-3 text-ink-2">A ping when you're assigned work, asked for an update or mentioned, and a short brief each morning.</p>
        <PushSettings />
      </section>
      </>}
      {show("app") && <section className="mt-6 rounded-lg border border-line bg-surface p-5">
        <h2 className="mb-3 text-[16px]">Phone app</h2>
        <PhoneApp />
      </section>}
      {show("workspace") && admin && (
        <section className="mt-6 rounded-lg border border-line bg-surface p-5">
          <h2 className="mb-3 text-[16px]">Workspace security</h2>
          <RequireMfa on={requireMfa} />
        </section>
      )}
      {show("shortcuts") && <section className="mt-6 rounded-lg border border-line bg-surface p-5">
        <h2 className="mb-3 text-[16px]">Keyboard shortcuts</h2>
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-ink-2">
          {[["⌘ K", "Search or jump anywhere"], ["C", "New task"], ["U", "Ask someone for an update"], ["G then D", "Today"], ["G then T", "Tasks"], ["G then O", "Goals"], ["G then I", "Inbox"], ["G then P", "Docs"], ["G then M", "Team"], ["G then W", "Weekly review"], ["G then R", "Requests"], ["A", "Ask Niyyah"], ["Enter", "Done, in focus mode"], ["L", "Later, in focus mode"], ["↵", "Save in quick add"]].map(([k, v]) => (
            <Fragment key={k}><dt className="flex gap-1">{k.split(" ").map((p, i) => p === "then" ? <span key={i} className="px-0.5 text-ink-3">then</span> : <kbd key={i}>{p}</kbd>)}</dt><dd>{v}</dd></Fragment>
          ))}
        </dl>
      </section>}
      </div>
      </div>
    </div>
  );
}
