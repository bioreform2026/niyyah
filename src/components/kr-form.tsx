"use client";

import clsx from "clsx";
import { Hash, Percent, Banknote, Flag, ListChecks } from "lucide-react";
import type { Member } from "@/lib/queries";
import { Explain } from "./guide";

export type Metric = "number" | "percent" | "currency" | "tasks" | "milestone";
export type KrDraft = { title: string; ownerId: string; metric: Metric; startValue: string; targetValue: string; unit: string; weight: number };

const KINDS: { k: Metric; icon: typeof Hash; label: string; hint: string }[] = [
  { k: "number", icon: Hash, label: "A count", hint: "accounts, orders, bags, kg" },
  { k: "percent", icon: Percent, label: "A percentage", hint: "on-time delivery, repeat rate" },
  { k: "currency", icon: Banknote, label: "Money", hint: "revenue, collections, savings" },
  { k: "milestone", icon: Flag, label: "A milestone", hint: "done or not: licence received" },
  { k: "tasks", icon: ListChecks, label: "Finishing tasks", hint: "progress = linked tasks done" },
];
const UNITS = ["accounts", "orders", "customers", "bags", "kg", "tonnes", "units/day", "hotels"];
const CURRENCIES = ["₹", "AED ", "$"];

const n = (v: string) => (v.trim() === "" ? NaN : Number(v.replace(/,/g, "")));
const fmt = (d: KrDraft, v: number) => d.metric === "percent" ? `${v}%` : d.metric === "currency" ? `${d.unit || "₹"}${v.toLocaleString("en-IN")}` : `${v.toLocaleString("en-IN")}${d.unit ? ` ${d.unit}` : ""}`;

/** Checks a draft and returns a plain-language problem, or null when it can be saved. */
export function krProblem(d: KrDraft) {
  if (!d.title.trim()) return "Write the result you want first.";
  if (d.metric === "tasks" || d.metric === "milestone") return null;
  if (!Number.isFinite(n(d.targetValue))) return "Say where you want to be by the end of the quarter.";
  if (!Number.isFinite(n(d.startValue))) return "Say where you are today (0 is fine).";
  if (n(d.startValue) === n(d.targetValue)) return "Today and the target are the same, so there's nothing to move.";
  return null;
}
/** The values to save, with milestones and task-based results filled in for you. */
export function krValues(d: KrDraft) {
  if (d.metric === "milestone") return { startValue: 0, targetValue: 1, unit: null };
  if (d.metric === "tasks") return { startValue: 0, targetValue: 1, unit: null };
  return { startValue: n(d.startValue) || 0, targetValue: n(d.targetValue), unit: d.metric === "percent" ? null : d.unit.trim() || (d.metric === "currency" ? "₹" : null) };
}

/** One form for adding and editing a key result, written as a sentence you fill in. */
export function KrForm({ d, set, team, fixedOwner, lockKind }: { d: KrDraft; set: (d: KrDraft) => void; team: Member[]; fixedOwner?: boolean; lockKind?: boolean }) {
  const start = n(d.startValue), target = n(d.targetValue);
  const ready = Number.isFinite(start) && Number.isFinite(target) && start !== target;
  return (
    <div className="space-y-6">
      <div>
        <label htmlFor="kr-title" className="mb-1.5 block font-semibold">What result will show it worked?</label>
        <input id="kr-title" autoFocus className="field" value={d.title} onChange={(e) => set({ ...d, title: e.target.value })} placeholder="e.g. Signed purchase orders from UAE hotels" />
        <p className="mt-1.5 text-[14px] text-ink-3">Write the outcome, not the activity: “10 hotels ordering from us”, not “call hotels”.</p>
      </div>

      <fieldset disabled={lockKind}>
        <legend className="mb-2 font-semibold">How will you measure it?</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="radiogroup">
          {KINDS.map(({ k, icon: Icon, label, hint }) => (
            <button key={k} type="button" role="radio" aria-checked={d.metric === k} onClick={() => set({ ...d, metric: k, unit: k === "currency" ? (d.unit && CURRENCIES.includes(d.unit) ? d.unit : "₹") : k === "number" && CURRENCIES.includes(d.unit) ? "" : d.unit })}
              className={clsx("flex min-h-[76px] flex-col items-start gap-1 rounded-[12px] border-[1.5px] p-3 text-left transition-colors", d.metric === k ? "border-ink bg-surface" : "border-transparent bg-surface-2 hover:bg-surface-3")}>
              <Icon size={18} className={d.metric === k ? "text-ink" : "text-ink-3"} />
              <span className="font-semibold leading-5">{label}</span>
              <span className="text-[13px] leading-4 text-ink-3">{hint}</span>
            </button>
          ))}
        </div>
      </fieldset>

      {d.metric === "milestone" && <p className="rounded-[12px] bg-surface-2 px-4 py-3 text-ink-2">It starts as <b className="font-semibold text-ink">Not yet</b>. When it happens, check in and mark it <b className="font-semibold text-ink">Done</b>. Progress jumps to 100%.</p>}
      {d.metric === "tasks" && <p className="rounded-[12px] bg-surface-2 px-4 py-3 text-ink-2">Link tasks to this key result when you add them. As they (and their sub-tasks) finish, progress fills on its own. No check-ins needed.</p>}

      {(d.metric === "number" || d.metric === "percent" || d.metric === "currency") && (
        <div className="space-y-3">
          <p className="font-semibold">Where are you, and where do you want to be?</p>
          {d.metric === "currency" && (
            <div className="seg" role="radiogroup" aria-label="Currency">
              {CURRENCIES.map((c) => <button key={c} type="button" role="radio" aria-checked={d.unit === c} aria-pressed={d.unit === c} onClick={() => set({ ...d, unit: c })}>{c.trim()}</button>)}
            </div>
          )}
          <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-3">
            <label className="block">
              <span className="mb-1.5 block text-[14px] text-ink-2">Today</span>
              <span className="relative block">
                <input inputMode="decimal" className="field pr-10 text-[17px] tabular-nums" value={d.startValue} onChange={(e) => set({ ...d, startValue: e.target.value })} placeholder="0" />
                {d.metric === "percent" && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-3">%</span>}
              </span>
            </label>
            <span className="pb-3 text-[20px] text-ink-3" aria-hidden>→</span>
            <label className="block">
              <span className="mb-1.5 block text-[14px] text-ink-2">By the end of the quarter</span>
              <span className="relative block">
                <input inputMode="decimal" className="field pr-10 text-[17px] tabular-nums" value={d.targetValue} onChange={(e) => set({ ...d, targetValue: e.target.value })} placeholder={d.metric === "percent" ? "95" : d.metric === "currency" ? "1500000" : "40"} />
                {d.metric === "percent" && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-3">%</span>}
              </span>
            </label>
          </div>
          {d.metric === "number" && (
            <div>
              <label htmlFor="kr-unit" className="mb-1.5 block text-[14px] text-ink-2">Counting what?</label>
              <input id="kr-unit" className="field" value={d.unit} onChange={(e) => set({ ...d, unit: e.target.value })} placeholder="accounts" />
              <div className="mt-2 flex flex-wrap gap-1.5">{UNITS.map((u) => <button key={u} type="button" className={clsx("chip h-8 text-[13px]", d.unit === u && "chip-on")} onClick={() => set({ ...d, unit: u })}>{u}</button>)}</div>
            </div>
          )}
          <p className="rounded-[12px] bg-surface-2 px-4 py-3 text-[15px]">
            {ready
              ? <>Reads as <b className="font-semibold">{fmt(d, start)} → {fmt(d, target)}</b>. {target < start ? "Going down is the goal, and that works too." : ""} Progress shows 0% today and 100% when you reach {fmt(d, target)}.</>
              : <span className="text-ink-3">Fill in both numbers to see how it reads. Going down works too, e.g. from 12 complaints to 3.</span>}
          </p>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {!fixedOwner && (
          <label className="block">
            <span className="mb-1.5 block font-semibold">Who owns it?</span>
            <select className="field" value={d.ownerId} onChange={(e) => set({ ...d, ownerId: e.target.value })}>{team.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
          </label>
        )}
        <div>
          <span className="mb-1.5 block font-semibold"><Explain term="weight">How much does it count?</Explain></span>
          <div className="seg w-full" role="radiogroup" aria-label="How much it counts">
            {([[0.5, "Half"], [1, "Normal"], [2, "Double"]] as const).map(([w, l]) => <button key={w} type="button" role="radio" aria-checked={d.weight === w} aria-pressed={d.weight === w} className="flex-1 justify-center" onClick={() => set({ ...d, weight: w })}>{l}</button>)}
          </div>
          <p className="mt-1.5 text-[13px] text-ink-3">Double means it moves the objective twice as much as the others.</p>
        </div>
      </div>
    </div>
  );
}
