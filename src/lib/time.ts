import { Coordinates, CalculationMethod, Madhab, PrayerTimes } from "adhan";
import type { Prayer, User } from "@/db/schema";

export const PRAYERS: Prayer[] = ["fajr", "dhuhr", "asr", "maghrib", "isha"];

export type Block = {
  id: Prayer;
  label: string;      // what the block is called in the UI
  arabic?: string;    // faith mode only
  start: Date;
  end: Date;
};

type TzUser = Pick<User, "timezone" | "lat" | "lng" | "faithMode" | "madhab">;

/** YYYY-MM-DD for "now" in a timezone. */
export function todayIn(tz: string, at = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
}

function tzOffsetMs(ms: number, tz: string) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" })
      .formatToParts(new Date(ms)).map((x) => [x.type, x.value]),
  );
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return asUtc - ms;
}

/** A wall-clock time on a date in a timezone, as an absolute Date. */
export function zoned(date: string, hhmm: string, tz: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  const [h, mi] = hhmm.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, h, mi);
  return new Date(guess - tzOffsetMs(guess, tz));
}

export function fmtTime(d: Date, tz: string) {
  return new Intl.DateTimeFormat("en-IN", { timeZone: tz, hour: "numeric", minute: "2-digit", hour12: true }).format(d).toLowerCase();
}

export function weekday(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sunday
}

export function prettyDate(date: string, today?: string) {
  if (today) {
    if (date === today) return "Today";
    if (date === addDays(today, 1)) return "Tomorrow";
    if (date === addDays(today, -1)) return "Yesterday";
  }
  const [y, m, d] = date.split("-").map(Number);
  return new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, d)));
}

const ARABIC: Record<Prayer, string> = { fajr: "الفجر", dhuhr: "الظهر", asr: "العصر", maghrib: "المغرب", isha: "العشاء" };
const NAMES: Record<Prayer, string> = { fajr: "Fajr", dhuhr: "Dhuhr", asr: "Asr", maghrib: "Maghrib", isha: "Isha" };
const NEUTRAL: Record<Prayer, [string, string]> = {
  fajr: ["Morning", "06:30"], dhuhr: ["Midday", "12:30"], asr: ["Afternoon", "15:30"], maghrib: ["Evening", "18:00"], isha: ["Night", "20:30"],
};

export function prayerName(p: Prayer, date?: string) {
  if (p === "dhuhr" && date && weekday(date) === 5) return "Jumu'ah";
  return NAMES[p];
}

export function salahTimes(u: TzUser, date: string) {
  const [y, m, d] = date.split("-").map(Number);
  const coords = new Coordinates(u.lat, u.lng);
  const params = u.timezone === "Asia/Dubai" ? CalculationMethod.Dubai() : u.timezone.startsWith("Asia/Riyadh") ? CalculationMethod.UmmAlQura() : CalculationMethod.Karachi();
  params.madhab = u.madhab === "shafi" ? Madhab.Shafi : Madhab.Hanafi;
  const t = new PrayerTimes(coords, new Date(y, m - 1, d, 12), params);
  return { fajr: t.fajr, sunrise: t.sunrise, dhuhr: t.dhuhr, asr: t.asr, maghrib: t.maghrib, isha: t.isha };
}

/** The five parts of a person's day. Faith mode anchors them to salah; otherwise to clock hours. */
export function dayBlocks(u: TzUser, date: string): Block[] {
  if (u.faithMode) {
    const t = salahTimes(u, date);
    const tomorrowFajr = salahTimes(u, addDays(date, 1)).fajr;
    return PRAYERS.map((p, i) => ({
      id: p,
      label: prayerName(p, date),
      arabic: ARABIC[p],
      start: t[p],
      end: i < 4 ? t[PRAYERS[i + 1]] : tomorrowFajr,
    }));
  }
  return PRAYERS.map((p, i) => ({
    id: p,
    label: NEUTRAL[p][0],
    start: zoned(date, NEUTRAL[p][1], u.timezone),
    end: i < 4 ? zoned(date, NEUTRAL[PRAYERS[i + 1]][1], u.timezone) : zoned(addDays(date, 1), "06:30", u.timezone),
  }));
}

export function blockLabel(u: Pick<User, "faithMode">, p: Prayer | null, date?: string) {
  if (!p) return "Anytime";
  return u.faithMode ? `After ${prayerName(p, date)}` : NEUTRAL[p][0];
}

export function currentBlockId(blocks: Block[], now = new Date()): Prayer {
  for (let i = blocks.length - 1; i >= 0; i--) if (now >= blocks[i].start) return blocks[i].id;
  return "isha"; // before Fajr counts as the night before
}

export function quarterOf(date: string) {
  const [y, m] = date.split("-").map(Number);
  return `${y}-Q${Math.floor((m - 1) / 3) + 1}`;
}

/** "5 pm" for today, "Tomorrow 11 am", "Fri 19 Dec", with the time when there is one. */
export function dueLabel(date: string | null | undefined, time: string | null | undefined, today: string) {
  if (!date) return null;
  const t = time ? (() => { const [h, m] = time.split(":").map(Number); return `${h % 12 || 12}${m ? ":" + String(m).padStart(2, "0") : ""} ${h < 12 ? "am" : "pm"}`; })() : "";
  if (date === today && t) return t;
  return t ? `${prettyDate(date, today)}, ${t}` : prettyDate(date, today);
}

/** "3h 15m", "45m", "0h" */
export const fmtHours = (h: number) => {
  const m = Math.round(h * 60);
  if (!m) return "0h";
  return m < 60 ? `${m}m` : m % 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m / 60}h`;
};
