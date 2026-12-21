/**
 * Faith features that need no database: the daily reminder and the Islamic calendar.
 * English lines are plain renderings of the meaning, not a published translation.
 */

export type Reminder = { ar?: string; en: string; ref: string };

export const REMINDERS: Reminder[] = [
  { ar: "إِنَّمَا الْأَعْمَالُ بِالنِّيَّاتِ", en: "Actions are only by intentions, and each person gets what they intended.", ref: "Sahih al-Bukhari 1, Sahih Muslim 1907" },
  { ar: "فَإِنَّ مَعَ الْعُسْرِ يُسْرًا", en: "So truly, with hardship comes ease.", ref: "Quran 94:5" },
  { ar: "وَمَن يَتَوَكَّلْ عَلَى اللَّهِ فَهُوَ حَسْبُهُ", en: "Whoever puts their trust in Allah, He is enough for them.", ref: "Quran 65:3" },
  { ar: "لَا يُكَلِّفُ اللَّهُ نَفْسًا إِلَّا وُسْعَهَا", en: "Allah does not burden a soul beyond what it can bear.", ref: "Quran 2:286" },
  { ar: "وَأَن لَّيْسَ لِلْإِنسَانِ إِلَّا مَا سَعَىٰ", en: "A person will have only what they strive for.", ref: "Quran 53:39" },
  { ar: "أَحَبُّ الأَعْمَالِ إِلَى اللَّهِ أَدْوَمُهَا وَإِنْ قَلَّ", en: "The deeds most loved by Allah are the ones done consistently, even if small.", ref: "Sahih al-Bukhari 6464, Sahih Muslim 783" },
  { ar: "اعْقِلْهَا وَتَوَكَّلْ", en: "Tie your camel, then trust in Allah.", ref: "Jami' at-Tirmidhi 2517" },
  { ar: "إِنَّ اللَّهَ يُحِبُّ إِذَا عَمِلَ أَحَدُكُمْ عَمَلًا أَنْ يُتْقِنَهُ", en: "Allah loves that when one of you does a piece of work, they do it with excellence.", ref: "al-Bayhaqi, Shu'ab al-Iman (graded hasan)" },
  { ar: "احْرِصْ عَلَى مَا يَنْفَعُكَ وَاسْتَعِنْ بِاللَّهِ وَلَا تَعْجَزْ", en: "Be eager for what benefits you, seek Allah's help, and don't give up.", ref: "Sahih Muslim 2664" },
  { ar: "وَقُلِ اعْمَلُوا فَسَيَرَى اللَّهُ عَمَلَكُمْ", en: "Say: work, for Allah will see your work.", ref: "Quran 9:105" },
  { ar: "فَإِذَا عَزَمْتَ فَتَوَكَّلْ عَلَى اللَّهِ", en: "Once you have decided, put your trust in Allah.", ref: "Quran 3:159" },
  { ar: "إِنَّ اللَّهَ لَا يُغَيِّرُ مَا بِقَوْمٍ حَتَّىٰ يُغَيِّرُوا مَا بِأَنفُسِهِمْ", en: "Allah does not change a people's condition until they change what is in themselves.", ref: "Quran 13:11" },
  { ar: "وَالْعَصْرِ", en: "By time: people are in loss, except those who believe, do good, and urge each other to truth and patience.", ref: "Quran 103:1–3" },
  { en: "Make the most of five before five: youth before old age, health before illness, wealth before need, free time before busyness, and life before death.", ref: "al-Hakim, al-Mustadrak 7846" },
  { en: "None of you truly believes until he loves for his brother what he loves for himself.", ref: "Sahih al-Bukhari 13, Sahih Muslim 45" },
];

/** The same reminder all day for everyone; a new one each day. */
export function reminderFor(date: string) {
  const d = Math.floor(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)) / 86400_000);
  return REMINDERS[d % REMINDERS.length];
}

const MONTHS = ["Muharram", "Safar", "Rabi' al-Awwal", "Rabi' al-Thani", "Jumada al-Ula", "Jumada al-Akhirah", "Rajab", "Sha'ban", "Ramadan", "Shawwal", "Dhu al-Qa'dah", "Dhu al-Hijjah"];

/** Hijri date for a Gregorian YYYY-MM-DD, on the Umm al-Qura calendar (local moon sighting can differ by a day). */
export function hijri(date: string) {
  const at = new Date(`${date}T12:00:00Z`);
  const parts = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", { day: "numeric", month: "numeric", year: "numeric", timeZone: "UTC" }).formatToParts(at);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value.replace(/\D/g, "") ?? 0);
  const d = get("day"), m = get("month"), y = get("year");
  return { d, m, y, month: MONTHS[m - 1] ?? "", label: `${d} ${MONTHS[m - 1] ?? ""}` };
}

export type HolyDay = { label: string; note?: string; kind: "eid" | "fast" | "season" };

/** Days in the Islamic year worth knowing about, kept to ones widely agreed on. */
export function holyDay(date: string): HolyDay | null {
  const { d, m } = hijri(date);
  if (m === 1 && d === 1) return { label: "Islamic New Year", kind: "season" };
  if (m === 1 && d === 9) return { label: "Tasu'a", note: "Sunnah to fast with Ashura", kind: "fast" };
  if (m === 1 && d === 10) return { label: "Ashura", note: "Sunnah fast", kind: "fast" };
  if (m === 9) return { label: `Ramadan ${d}`, note: d >= 21 ? "The last ten nights" : undefined, kind: "season" };
  if (m === 10 && d === 1) return { label: "Eid al-Fitr", note: "Eid Mubarak", kind: "eid" };
  if (m === 12 && d >= 1 && d <= 8) return { label: `Dhu al-Hijjah ${d}`, note: "The best ten days of the year", kind: "season" };
  if (m === 12 && d === 9) return { label: "Day of Arafah", note: "Sunnah fast for those not on Hajj", kind: "fast" };
  if (m === 12 && d === 10) return { label: "Eid al-Adha", note: "Eid Mubarak", kind: "eid" };
  if (m === 12 && d >= 11 && d <= 13) return { label: "Days of Tashreeq", kind: "eid" };
  if (d >= 13 && d <= 15 && m !== 9) return { label: "White day", note: "Sunnah fast (Ayyam al-Bid)", kind: "fast" };
  return null;
}
