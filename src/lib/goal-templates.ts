/** Personal goals people can start from in one tap. All numbers are editable afterwards. */
export type GoalTemplate = {
  key: string; faith: boolean; title: string; niyyah?: string; blurb: string;
  krs: { title: string; metric: "number" | "currency" | "milestone"; start?: number; target?: number; unit?: string }[];
};

export const GOAL_TEMPLATES: GoalTemplate[] = [
  { key: "quran", faith: true, title: "Grow closer to the Quran", niyyah: "To understand and live by the words of Allah", blurb: "Daily reading and one surah to memorise",
    krs: [{ title: "Pages of Quran read", metric: "number", start: 0, target: 150, unit: "pages" }, { title: "Memorise Surah al-Mulk", metric: "milestone" }] },
  { key: "salah", faith: true, title: "Guard the five prayers", niyyah: "To meet Allah five times a day, on time", blurb: "On time, and Fajr with jamaah",
    krs: [{ title: "Days with all five prayed on time", metric: "number", start: 0, target: 75, unit: "days" }, { title: "Fajr prayed with jamaah", metric: "number", start: 0, target: 30, unit: "days" }] },
  { key: "adhkar", faith: true, title: "Keep my tongue busy with dhikr", blurb: "Morning and evening adhkar",
    krs: [{ title: "Days with morning and evening adhkar", metric: "number", start: 0, target: 70, unit: "days" }] },
  { key: "sadaqah", faith: true, title: "Give regularly", niyyah: "Wealth does not decrease by charity", blurb: "A little, every week",
    krs: [{ title: "Weeks I gave sadaqah", metric: "number", start: 0, target: 13, unit: "weeks" }, { title: "Sadaqah given", metric: "currency", start: 0, target: 10000, unit: "₹" }] },
  { key: "ilm", faith: true, title: "Learn the deen", blurb: "Classes and books",
    krs: [{ title: "Lessons or classes attended", metric: "number", start: 0, target: 12, unit: "lessons" }, { title: "Books finished", metric: "number", start: 0, target: 2, unit: "books" }] },
  { key: "health", faith: false, title: "Look after my health", blurb: "Exercise and sleep",
    krs: [{ title: "Workouts done", metric: "number", start: 0, target: 36, unit: "workouts" }, { title: "Nights with 7 hours of sleep", metric: "number", start: 0, target: 60, unit: "nights" }] },
  { key: "skill", faith: false, title: "Get better at my craft", blurb: "One skill, practised weekly",
    krs: [{ title: "Hours of deliberate practice", metric: "number", start: 0, target: 30, unit: "hours" }, { title: "Finish one course", metric: "milestone" }] },
];
