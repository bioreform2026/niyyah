# Niyyah

BioReform's operating system for intentions and outcomes: OKRs, tasks, requests and a working day planned around salah.

## What's in it

- **Today**: the day as a sky from Fajr to Isha, with live prayer times for each person's city. Tasks sit in the part of the day they belong to (After Fajr, After Dhuhr and so on). Includes the salah log with jamaah, on time, late and qadha, a 7-day view, full-day streaks, and Muhasabah to close the day.
- **Salah features per person**: an admin turns them on or off for each member on the Team page. When they're off, the person gets a standard Morning, Midday, Afternoon, Evening, Night day, and no salah appears anywhere.
- **Tasks**: assign to anyone, link to a key result or keep as a one-time task, list or drag-and-drop board, comments, and "Ask for an update" from any task.
- **Requests**: update requests and tickets between people, with threads. A reply marks it Replied for the asker. A ticket can be turned into a task.
- **OKRs**: quarterly objectives and key results measured by a number, a percentage, money or linked tasks done. Check-ins carry a confidence score, health is computed against how far through the quarter we are, and each KR shows its linked tasks.
- **Inbox**: assignments, replies and update requests.
- **Speed**: ⌘K search and commands, `C` new task, `U` ask for an update, `G` then `D/T/R/O/I` to move around, ⌘↵ to save. Quick-add understands `@name`, `!urgent`, `^asr` and `tomorrow`.

## Stack

Next.js 15 (App Router, server actions), Postgres via Drizzle ORM, JWT session cookies, `adhan` for prayer times (Karachi method in India, Dubai method in the UAE, Umm al-Qura in Saudi; Hanafi or Shafi'i Asr per person).

## Deploy on Vercel

1. Push this folder to a GitHub repo and import it in Vercel.
2. In the project, add a Postgres database (Storage, then Neon). This sets `DATABASE_URL` and `DATABASE_URL_UNPOOLED`.
3. Add `AUTH_SECRET` with a random value: `openssl rand -base64 32`.
4. Deploy. The `vercel-build` script applies migrations before every build.
5. Open the site. With an empty database it goes to `/setup`, where you create the first admin. Add everyone else from **Team**.

## Local development

```bash
npm install
cp .env.example .env.local     # point DATABASE_URL at any Postgres
npm run db:migrate
npm run db:seed                # optional demo data; password niyyah2026
npm run dev
```

After changing `src/db/schema.ts`, run `npm run db:generate` and commit the new file in `drizzle/`.
