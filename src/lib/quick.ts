/**
 * Quick add: turns one line of ordinary writing into a task.
 *   "Send samples to Zepto fri 5pm @azhar !high #zepto"
 *   → title "Send samples to Zepto", Friday 17:00, Azhar, high, project Zepto, reminder at 17:00
 * Pure and dependency-free so it runs the same in the browser and in tests.
 */

export type Prayer = "fajr" | "dhuhr" | "asr" | "maghrib" | "isha";
export type Repeat = "none" | "daily" | "monsat" | "weekly" | "monthly";
export type Kind = "assignee" | "priority" | "project" | "date" | "time" | "block" | "repeat" | "remind" | "estimate";

export type QuickPerson = { id: string; name: string; email: string };
export type QuickProject = { id: string; name: string };

export type Parsed = {
  title: string;
  assigneeId?: string;
  priority?: "low" | "normal" | "high" | "urgent";
  projectId?: string;
  dueDate?: string; // YYYY-MM-DD
  dueTime?: string; // HH:MM
  block?: Prayer;
  repeat?: Repeat;
  remindBefore?: number; // minutes before the due time
  estimate?: number; // expected hours
  found: { kind: Kind; text: string; label: string }[];
};

const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const DAY_SHORT: Record<string, number> = { sun: 0, mon: 1, tue: 2, tues: 2, wed: 3, thu: 4, thur: 4, thurs: 4, fri: 5, sat: 6 };
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const BLOCK_WORDS: Record<string, Prayer> = {
  fajr: "fajr", dhuhr: "dhuhr", zuhr: "dhuhr", zohar: "dhuhr", asr: "asr", maghrib: "maghrib", isha: "isha",
};
const PART_WORDS: Record<string, Prayer> = { morning: "fajr", midday: "dhuhr", afternoon: "asr", evening: "maghrib", night: "isha" };

export function addDays(date: string, n: number) {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
const weekday = (date: string) => { const [y, m, d] = date.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); };
const pad = (n: number) => String(n).padStart(2, "0");

function dayIndex(w: string): number | undefined {
  const k = w.toLowerCase();
  const full = DAYS.indexOf(k);
  if (full >= 0) return full;
  return DAY_SHORT[k];
}

function nextWeekday(today: string, target: number, skipToday = false) {
  let diff = (target - weekday(today) + 7) % 7;
  if (diff === 0 && skipToday) diff = 7;
  return addDays(today, diff);
}

function monthDate(today: string, day: number, month: number) {
  const y = Number(today.slice(0, 4));
  if (day < 1 || day > 31 || month < 0 || month > 11) return undefined;
  let iso = `${y}-${pad(month + 1)}-${pad(day)}`;
  if (new Date(iso + "T00:00:00Z").getUTCDate() !== day) return undefined; // 31 feb
  if (iso < today) iso = `${y + 1}-${pad(month + 1)}-${pad(day)}`;
  return iso;
}

const prettyTime = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  const hh = h % 12 || 12;
  return `${hh}${m ? ":" + pad(m) : ""} ${h < 12 ? "am" : "pm"}`;
};
export function prettyDate(d: string, today: string) {
  if (d === today) return "Today";
  if (d === addDays(today, 1)) return "Tomorrow";
  const [y, m, dd] = d.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, dd));
  const diff = (dt.getTime() - new Date(today + "T00:00:00Z").getTime()) / 86400000;
  if (diff > 1 && diff < 7) return DAYS[dt.getUTCDay()][0].toUpperCase() + DAYS[dt.getUTCDay()].slice(1, 3);
  return `${dd} ${MONTHS[m - 1][0].toUpperCase()}${MONTHS[m - 1].slice(1)}${y !== Number(today.slice(0, 4)) ? " " + y : ""}`;
}
export { prettyTime };

type Ctx = { today: string; nowMinutes: number; team: QuickPerson[]; projects: QuickProject[]; faith: boolean; ignore?: Set<Kind> };

export function parseQuick(input: string, ctx: Ctx): Parsed {
  const out: Parsed = { title: input, found: [] };
  const skip = (k: Kind) => ctx.ignore?.has(k);
  let t = ` ${input} `;
  const take = (re: RegExp, kind: Kind, fn: (m: RegExpExecArray) => string | null) => {
    if (skip(kind) || out.found.some((f) => f.kind === kind)) return;
    const m = re.exec(t);
    if (!m) return;
    const label = fn(m);
    if (label === null) return;
    out.found.push({ kind, text: m[0].trim(), label });
    t = t.slice(0, m.index) + " " + t.slice(m.index + m[0].length);
  };

  // @person: first name, any part of the name, or email prefix
  take(/\s@([\p{L}][\p{L}.'-]*)/u, "assignee", (m) => {
    const q = m[1].toLowerCase().replace(/[.'-]+$/, "");
    const hits = ctx.team.filter((u) => u.name.toLowerCase().split(/\s+/).some((p) => p.startsWith(q)) || u.email.toLowerCase().startsWith(q));
    if (hits.length !== 1) return null;
    out.assigneeId = hits[0].id;
    return hits[0].name;
  });

  // priority: !urgent, !high, !low, !!, !!!, or a lone "urgent"/"asap"
  take(/\s(!{1,3})(urgent|high|low|normal)?(?=\s)/i, "priority", (m) => {
    const p = (m[2]?.toLowerCase() ?? (m[1].length >= 3 ? "urgent" : m[1].length === 2 ? "high" : "")) as Parsed["priority"] | "";
    if (!p) return null;
    out.priority = p;
    return p[0].toUpperCase() + p.slice(1);
  });
  take(/\s(asap|urgently)(?=\s)/i, "priority", () => { out.priority = "urgent"; return "Urgent"; });

  // #project
  take(/\s#([\p{L}\d][\p{L}\d_-]*)/u, "project", (m) => {
    const q = m[1].toLowerCase().replace(/[_-]/g, " ");
    const hits = ctx.projects.filter((p) => p.name.toLowerCase().startsWith(q) || p.name.toLowerCase().split(/\s+/).some((w) => w.startsWith(q)));
    if (hits.length !== 1) return null;
    out.projectId = hits[0].id;
    return hits[0].name;
  });

  // repeat
  take(/\s(every\s?day|daily)(?=\s)/i, "repeat", () => { out.repeat = "daily"; return "Every day"; });
  take(/\s(every\s+weekday|weekdays|mon(?:day)?\s*(?:-|to)\s*sat(?:urday)?)(?=\s)/i, "repeat", () => { out.repeat = "monsat"; return "Mon to Sat"; });
  take(/\s(every\s+month|monthly)(?=\s)/i, "repeat", () => { out.repeat = "monthly"; return "Monthly"; });
  take(/\s(every\s+week|weekly)(?=\s)/i, "repeat", () => { out.repeat = "weekly"; return "Weekly"; });
  take(/\severy\s+(sun|mon|tue|tues|wed|thu|thur|thurs|fri|sat)(?:day|nesday|sday|urday)?(?=\s)/i, "repeat", (m) => {
    const d = dayIndex(m[1]);
    if (d === undefined) return null;
    out.repeat = "weekly";
    out.dueDate ??= nextWeekday(ctx.today, d);
    return `Every ${DAYS[d][0].toUpperCase()}${DAYS[d].slice(1)}`;
  });

  // expected time: "~2h", "~45m", "~1h30m", "takes 2h"
  take(/\s(?:~|takes\s+)(\d{1,3}(?:\.\d+)?)\s*(h|hr|hrs|hours?|m|min|mins|minutes)(?:\s*(\d{1,2})\s*m(?:in)?s?)?(?=\s)/i, "estimate", (m) => {
    const h = /^h/i.test(m[2]) ? Number(m[1]) + Number(m[3] ?? 0) / 60 : Number(m[1]) / 60;
    if (!h || h > 200) return null;
    out.estimate = Math.round(h * 100) / 100;
    const mins = Math.round(h * 60);
    return `Takes ${mins < 60 ? `${mins}m` : `${Math.floor(mins / 60)}h${mins % 60 ? ` ${mins % 60}m` : ""}`}`;
  });

  // reminder offset: "remind 30m before", "remind me 1h before"
  take(/\sremind(?:\s+me)?\s+(\d{1,3})\s*(m|min|mins|minutes|h|hr|hrs|hour|hours)\s+before(?=\s)/i, "remind", (m) => {
    const n = Number(m[1]) * (/^h/i.test(m[2]) ? 60 : 1);
    if (!n || n > 7 * 24 * 60) return null;
    out.remindBefore = n;
    return n >= 60 && n % 60 === 0 ? `Remind ${n / 60}h before` : `Remind ${n}m before`;
  });

  // time: 5pm, 5:30 pm, 17:00, 5.30pm, at 5, noon, eod, tonight
  take(/\s(?:at\s+|by\s+|@\s?)?(\d{1,2})(?:[:.](\d{2}))?\s?(am|pm)(?=\s)/i, "time", (m) => {
    let h = Number(m[1]); const mi = Number(m[2] ?? 0);
    if (h < 1 || h > 12 || mi > 59) return null;
    if (m[3].toLowerCase() === "pm" && h < 12) h += 12;
    if (m[3].toLowerCase() === "am" && h === 12) h = 0;
    out.dueTime = `${pad(h)}:${pad(mi)}`;
    return prettyTime(out.dueTime);
  });
  take(/\s(?:at\s+|by\s+)?([01]?\d|2[0-3]):([0-5]\d)(?=\s)/, "time", (m) => {
    out.dueTime = `${pad(Number(m[1]))}:${m[2]}`;
    return prettyTime(out.dueTime);
  });
  take(/\s(?:at|by)\s+(\d{1,2})(?=\s)/i, "time", (m) => {
    let h = Number(m[1]);
    if (h < 1 || h > 23) return null;
    if (h <= 7) h += 12; // "at 5" means 5 pm at work
    out.dueTime = `${pad(h)}:00`;
    return prettyTime(out.dueTime);
  });
  take(/\s(?:at\s+|by\s+)?(noon|midday)(?=\s)/i, "time", () => { out.dueTime = "12:00"; return "12 pm"; });
  take(/\s(?:by\s+)?(eod|end of day)(?=\s)/i, "time", () => { out.dueTime = "18:00"; return "6 pm"; });
  take(/\s(tonight)(?=\s)/i, "time", () => { out.dueTime = "21:00"; out.dueDate ??= ctx.today; return "Tonight"; });

  // date
  const setDate = (d: string | undefined) => { if (!d) return null; out.dueDate = d; return prettyDate(d, ctx.today); };
  take(/\s(?:on\s+|by\s+)?(today|tod)(?=\s)/i, "date", () => setDate(ctx.today));
  take(/\s(?:on\s+|by\s+)?(tomorrow|tmrw|tmr|tom)(?=\s)/i, "date", () => setDate(addDays(ctx.today, 1)));
  take(/\s(?:on\s+|by\s+)?(?:the\s+)?day after tomorrow(?=\s)/i, "date", () => setDate(addDays(ctx.today, 2)));
  take(/\s(?:in\s+)(\d{1,2}|a|one|two|three)\s+(day|days|week|weeks)(?=\s)/i, "date", (m) => {
    const n = ({ a: 1, one: 1, two: 2, three: 3 } as Record<string, number>)[m[1].toLowerCase()] ?? Number(m[1]);
    return setDate(addDays(ctx.today, /week/i.test(m[2]) ? n * 7 : n));
  });
  take(/\s(?:by\s+)?next\s+week(?=\s)/i, "date", () => setDate(nextWeekday(ctx.today, 1, true)));
  take(/\s(?:by\s+|on\s+|this\s+)?(?:the\s+)?weekend(?=\s)/i, "date", () => setDate(nextWeekday(ctx.today, 6)));
  take(/\s(?:on\s+|by\s+|this\s+|(next)\s+)?(sun|mon|tue|tues|wed|thu|thur|thurs|fri|sat)(?:day|nesday|sday|urday)?(?=\s)/i, "date", (m) => {
    const d = dayIndex(m[2]);
    if (d === undefined) return null;
    return setDate(nextWeekday(ctx.today, d, !!m[1] || weekday(ctx.today) === d));
  });
  take(/\s(?:on\s+|by\s+)?(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*(?=\s)/i, "date", (m) =>
    setDate(monthDate(ctx.today, Number(m[1]), MONTHS.indexOf(m[2].toLowerCase().slice(0, 3)))));
  take(/\s(?:on\s+|by\s+)?(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+(\d{1,2})(?:st|nd|rd|th)?(?=\s)/i, "date", (m) =>
    setDate(monthDate(ctx.today, Number(m[2]), MONTHS.indexOf(m[1].toLowerCase().slice(0, 3)))));
  take(/\s(?:on\s+|by\s+)?(\d{1,2})[/](\d{1,2})(?=\s)/, "date", (m) => setDate(monthDate(ctx.today, Number(m[1]), Number(m[2]) - 1)));

  // part of day: "after asr", "^asr", "this morning"
  take(/\s(?:\^|after\s+|before\s+)(fajr|dhuhr|zuhr|zohar|asr|maghrib|isha)(?=\s)/i, "block", (m) => {
    out.block = BLOCK_WORDS[m[1].toLowerCase()];
    return ctx.faith ? `After ${out.block[0].toUpperCase()}${out.block.slice(1)}` : "";
  });
  take(/\s(?:\^|this\s+|in the\s+)(morning|midday|afternoon|evening|night)(?=\s)/i, "block", (m) => {
    out.block = PART_WORDS[m[1].toLowerCase()];
    return m[1][0].toUpperCase() + m[1].slice(1).toLowerCase();
  });

  // a time without a date: today if it's still ahead, otherwise tomorrow
  if (out.dueTime && !out.dueDate) {
    const [h, m] = out.dueTime.split(":").map(Number);
    out.dueDate = h * 60 + m > ctx.nowMinutes ? ctx.today : addDays(ctx.today, 1);
    const d = out.found.find((f) => f.kind === "time");
    if (d && out.dueDate !== ctx.today) d.label = `Tomorrow ${d.label}`;
  }

  out.title = t.replace(/\s+/g, " ").replace(/\s+(on|at|by|for|due)$/i, "").trim();
  out.found = out.found.filter((f) => f.label);
  return out;
}
