/**
 * Local demo data only. Production starts empty and the first admin is created at /setup.
 * Run: npm run db:seed   (refuses to run against a database that already has users)
 */
import postgres from "postgres";
import bcrypt from "bcryptjs";
import { drizzle } from "drizzle-orm/postgres-js";
import { count } from "drizzle-orm";
import * as s from "../src/db/schema";
import { addDays, quarterOf, todayIn } from "../src/lib/time";

async function main() {
  const sql = postgres(process.env.DATABASE_URL ?? "postgres://postgres:postgres@localhost:5433/postgres", { max: 1, prepare: false });
  const db = drizzle(sql, { schema: s });
  const [{ n }] = await db.select({ n: count() }).from(s.users);
  if (n > 0) { console.log("Database already has users, skipping seed."); await sql.end(); return; }

  const hash = await bcrypt.hash("niyyah2026", 10);
  const [azhar, rehan, mujeeb, muzammil] = await db.insert(s.users).values([
    { name: "Mohammed Azhar", email: "azhar@bioreform.in", passwordHash: hash, title: "Founder & CEO", role: "admin", faithMode: true, color: "#1C4A32" },
    { name: "Rehan Uddin", email: "rehan@bioreform.in", passwordHash: hash, title: "CMO", role: "admin", faithMode: true, color: "#2F5D8A" },
    { name: "Mujeeb Uddin", email: "mujeeb@bioreform.in", passwordHash: hash, title: "Director", role: "member", faithMode: true, color: "#8A4B2F", city: "Dubai", lat: 25.2048, lng: 55.2708, timezone: "Asia/Dubai", madhab: "hanafi" },
    { name: "Muzammil Khan", email: "muzammil@bioreform.in", passwordHash: hash, title: "Factory supervisor", role: "member", faithMode: false, color: "#2F7A74" },
  ]).returning();

  const today = todayIn("Asia/Kolkata");
  const q = quarterOf(today);
  const [o1, o2, o3] = await db.insert(s.objectives).values([
    { title: "Open the UAE market with paying hospitality accounts", description: "Prove repeat demand outside India before the next raise.", quarter: q, ownerId: mujeeb.id },
    { title: "Run Kothur at stable output", description: "Finish the move from Jeedimetla and hit consistent daily volumes.", quarter: q, ownerId: azhar.id },
    { title: "Close the ₹1.5 crore round", quarter: q, ownerId: azhar.id },
  ]).returning();

  const krs = await db.insert(s.keyResults).values([
    { objectiveId: o1.id, title: "Signed purchase orders from UAE hotels and cloud kitchens", ownerId: mujeeb.id, metric: "number", startValue: 0, targetValue: 10, currentValue: 4, unit: "accounts", confidence: 6 },
    { objectiveId: o1.id, title: "RAKEZ licence and bank account active", ownerId: rehan.id, metric: "tasks", confidence: 8 },
    { objectiveId: o2.id, title: "Daily output at Kothur", ownerId: muzammil.id, metric: "number", startValue: 0, targetValue: 40000, currentValue: 26000, unit: "units/day", confidence: 7 },
    { objectiveId: o2.id, title: "Machines moved and commissioned", ownerId: azhar.id, metric: "tasks", confidence: 8 },
    { objectiveId: o3.id, title: "Committed capital", ownerId: azhar.id, metric: "currency", startValue: 0, targetValue: 15000000, currentValue: 6000000, unit: "₹", confidence: 5 },
  ]).returning();

  await db.insert(s.tasks).values([
    { title: "Send revised quote to Ownly for co-branded bags", assigneeId: rehan.id, creatorId: azhar.id, priority: "high", dueDate: today, block: "fajr", keyResultId: null },
    { title: "Finalise memorandum for RAKEZ submission", assigneeId: rehan.id, creatorId: rehan.id, dueDate: today, block: "dhuhr", keyResultId: krs[1].id },
    { title: "Book bank appointment in RAK", assigneeId: rehan.id, creatorId: mujeeb.id, dueDate: addDays(today, -1), block: "asr", keyResultId: krs[1].id, priority: "urgent" },
    { title: "Review Hub71 follow-up list", assigneeId: rehan.id, creatorId: rehan.id, block: "maghrib", dueDate: today },
    { title: "Brand guidelines one-pager for distributors", assigneeId: rehan.id, creatorId: rehan.id, status: "doing", dueDate: addDays(today, 2) },
    { title: "Draft investor update for November", assigneeId: azhar.id, creatorId: azhar.id, dueDate: today, block: "isha", keyResultId: krs[4].id, priority: "high" },
    { title: "Commission extruder line 2", assigneeId: muzammil.id, creatorId: azhar.id, dueDate: addDays(today, 1), keyResultId: krs[3].id, status: "doing" },
    { title: "Shift raw material stock to Kothur store", assigneeId: muzammil.id, creatorId: azhar.id, keyResultId: krs[3].id, status: "done", completedAt: new Date() },
    { title: "Electrical load sign-off for Kothur", assigneeId: azhar.id, creatorId: azhar.id, keyResultId: krs[3].id, status: "done", completedAt: new Date(Date.now() - 864e5 * 3) },
    { title: "Sample kit to Jumeirah group procurement", assigneeId: mujeeb.id, creatorId: rehan.id, dueDate: addDays(today, 3), keyResultId: krs[0].id },
    { title: "Trade licence copy notarised", assigneeId: rehan.id, creatorId: rehan.id, keyResultId: krs[1].id, status: "done", completedAt: new Date(Date.now() - 864e5 * 5) },
  ]);

  const [r1] = await db.insert(s.requests).values([
    { type: "update", title: "Where are we on the Jumeirah samples?", body: "Need a status before Thursday's investor call.", fromId: azhar.id, toId: rehan.id, keyResultId: krs[0].id, dueDate: addDays(today, 1) },
    { type: "ticket", title: "Label printer at Kothur jams on 100mm rolls", body: "Happens every 20 to 30 labels. Have tried a new roll.", fromId: muzammil.id, toId: azhar.id, priority: "high" },
    { type: "update", title: "Bank account opening documents", fromId: rehan.id, toId: mujeeb.id, status: "answered", keyResultId: krs[1].id },
  ]).returning();
  await db.insert(s.comments).values({ parentType: "request", parentId: r1.id, authorId: azhar.id, body: "Also check if they want the 500ml or 750ml bowls in the kit." });

  await db.insert(s.notifications).values([
    { userId: rehan.id, actorId: azhar.id, text: "Mohammed Azhar asked you for an update: “Where are we on the Jumeirah samples?”", href: "/requests/1" },
    { userId: rehan.id, actorId: azhar.id, text: "Mohammed Azhar assigned you “Send revised quote to Ownly for co-branded bags”", href: "/tasks/1" },
    { userId: rehan.id, actorId: mujeeb.id, text: "Mujeeb Uddin replied to “Bank account opening documents”", href: "/requests/3" },
  ]);

  // a week of salah history for Rehan
  const logs: (typeof s.salahLogs.$inferInsert)[] = [];
  const statuses = ["jamaah", "ontime", "ontime", "jamaah", "late"] as const;
  for (let d = 1; d <= 6; d++) {
    const date = addDays(today, -d);
    (["fajr", "dhuhr", "asr", "maghrib", "isha"] as const).forEach((p, i) => {
      if (d === 4 && i === 0) return;
      logs.push({ userId: rehan.id, date, prayer: p, status: statuses[(i + d) % 5] });
    });
  }
  logs.push({ userId: rehan.id, date: today, prayer: "fajr", status: "jamaah" });
  await db.insert(s.salahLogs).values(logs);
  await db.insert(s.dayLogs).values([1, 2, 3].map((d) => ({ userId: rehan.id, date: addDays(today, -d), wentWell: "Good day" })));

  console.log("Seeded. Sign in as rehan@bioreform.in / niyyah2026");
  await sql.end();
}
main().catch((e) => { console.error(e); process.exit(1); });
