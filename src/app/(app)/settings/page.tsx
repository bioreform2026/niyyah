import { Fragment } from "react";
import { requireUser } from "@/lib/auth";
import { SettingsForm, SignOutEverywhere } from "@/components/settings-client";
import { PushSettings } from "@/components/push-toggle";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const me = await requireUser();
  return (
    <div className="mx-auto max-w-[620px] px-5 py-7 md:px-8">
      <h1 className="mb-1 text-[24px] leading-7">Settings</h1>
      <p className="mb-5 text-ink-2">{me.email}</p>
      <SettingsForm name={me.name} city={me.city} madhab={me.madhab} faith={me.faithMode} />
      <section className="mt-6 rounded-lg border border-line bg-surface p-5">
        <h2 className="mb-3 text-[16px]">Security</h2>
        <SignOutEverywhere />
      </section>
      <section className="mt-6 rounded-lg border border-line bg-surface p-5">
        <h2 className="mb-1 text-[15px] font-semibold">Notifications</h2>
        <p className="mb-3 text-ink-2">A ping when you're assigned work, asked for an update or mentioned, and a short brief each morning.</p>
        <PushSettings />
      </section>
      <section className="mt-6 rounded-lg border border-line bg-surface p-5">
        <h2 className="mb-3 text-[15px] font-semibold">Keyboard shortcuts</h2>
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-ink-2">
          {[["⌘ K", "Search or jump anywhere"], ["C", "New task"], ["U", "Ask someone for an update"], ["G then D", "Today"], ["G then T", "Tasks"], ["G then R", "Requests"], ["G then O", "OKRs"], ["G then W", "Weekly review"], ["G then I", "Inbox"], ["⌘ ↵", "Save or send"]].map(([k, v]) => (
            <Fragment key={k}><dt className="flex gap-1">{k.split(" ").map((p, i) => p === "then" ? <span key={i} className="px-0.5 text-ink-3">then</span> : <kbd key={i}>{p}</kbd>)}</dt><dd>{v}</dd></Fragment>
          ))}
        </dl>
      </section>
    </div>
  );
}
