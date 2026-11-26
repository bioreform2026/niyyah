# Niyyah

BioReform's operating system for intentions and outcomes: OKRs, tasks, requests and a working day planned around salah.

## What's in it

- **Today**: the day as a sky from Fajr to Isha, with live prayer times for each person's city. Tasks sit in the part of the day they belong to (After Fajr, After Dhuhr and so on). Includes the salah log with jamaah, on time, late and qadha, a 7-day view, full-day streaks, and Muhasabah to close the day.
- **Salah features per person**: an admin turns them on or off for each member on the Team page. When they're off, the person gets a standard Morning, Midday, Afternoon, Evening, Night day, and no salah appears anywhere.
- **Tasks**: assign to anyone, link to a key result or keep as a one-time task, list or drag-and-drop board, comments, and "Ask for an update" from any task.
- **Requests**: update requests and tickets between people, with threads. A reply marks it Replied for the asker. A ticket can be turned into a task.
- **OKRs**: quarterly objectives and key results measured by a number, a percentage, money or linked tasks done. Check-ins carry a confidence score, health is computed against how far through the quarter we are, and each KR shows its linked tasks.
- **Routines**: repeating tasks (every day, Mon to Sat, weekly, monthly, or chosen days) that appear on Today by themselves. Missed copies don't pile up. Overdue one-off tasks move to today in one tap.
- **Checklists** inside any task, with progress shown on the task row.
- **@mentions** in any conversation. The picker uses the part of a name nobody else shares, such as @Azhar rather than @Mohammed.
- **Weekly review**: what each person finished, open and overdue work, requests waiting on them, key results with no check-in in 7 days, and the tasks that moved an OKR.
- **Inbox and push notifications**: assignments, replies, update requests and mentions, on the phone or desktop. On iPhone, add Niyyah to the Home Screen first. A morning brief goes out at 7:00 am IST.
- **Installable**: works as an app from the Home Screen or the desktop dock.
- **Speed**: ⌘K search and commands, `C` new task, `U` ask for an update, `G` then `D/T/R/O/I` to move around, ⌘↵ to save. Quick-add understands `@name`, `!urgent`, `^asr` and `tomorrow`.

## Stack

Next.js 15 (App Router, server actions), Postgres via Drizzle ORM, JWT session cookies, `adhan` for prayer times (Karachi method in India, Dubai method in the UAE, Umm al-Qura in Saudi; Hanafi or Shafi'i Asr per person).

## Deploy on Vercel

1. Push this folder to a GitHub repo and import it in Vercel.
2. In the project, add a Postgres database (Storage, then Neon). This sets `DATABASE_URL` and `DATABASE_URL_UNPOOLED`.
3. Add `AUTH_SECRET` with a random value: `openssl rand -base64 32`.
   For notifications add `NEXT_PUBLIC_VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` (`npx web-push generate-vapid-keys`), and `CRON_SECRET` for the morning brief.
4. Deploy. The `vercel-build` script applies migrations before every build.
5. Open the site. With an empty database it goes to `/setup`, where you create the first admin. Add everyone else from **Team**.

## Local development

```bash
npm install
cp .env.example .env.local     # point DATABASE_URL at any Postgres
npm run db:migrate
npm run db:seed                # optional demo data
npm run dev
```

After changing `src/db/schema.ts`, run `npm run db:generate` and commit the new file in `drizzle/`.
