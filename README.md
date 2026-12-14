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

## Backups and restore

**Three copies, two providers, one locked (3-2-1)**
1. The live database at Neon (6-hour instant restore on the free plan).
2. Nightly at 3:00 am IST the app exports and encrypts the whole database to Vercel Blob (30 daily, 12 monthly) **and** to the off-site bucket in Backblaze B2.
3. Nightly at 4:00 am IST a GitHub Actions job (`.github/workflows/db-backup.yml`), independent of Vercel and the app, takes a native `pg_dump` from Neon, encrypts it to an age public key and stores it in the B2 bucket. Every Sunday it restores the newest dump into a throwaway Postgres and checks the data. A failed run emails the repo owner.

The B2 bucket has Object Lock with a 90-day default retention: objects can't be deleted or overwritten for 90 days, even with the app's own keys. Keep two-factor login on the Backblaze account. A lifecycle rule removes copies once they are older than the lock, so storage stays small.

Off-site settings (Vercel env and GitHub secrets use the same names): `OFFSITE_ENDPOINT` (the bucket's S3 endpoint, e.g. `https://s3.us-west-004.backblazeb2.com`), `OFFSITE_BUCKET`, `OFFSITE_KEY_ID`, `OFFSITE_SECRET`. Any S3-compatible provider works (Cloudflare R2, Amazon S3); the Settings panel names the provider from the endpoint.

**What's protected in the app**
- The whole database is exported every night at 3:00 am IST (`/api/cron/backup`), gzipped and encrypted with AES-256-GCM using `BACKUP_KEY`. 30 daily and 12 monthly copies are kept in the private Blob store under `backups/`.
- Every attached file is copied once to `backups/files/`. Deleted files sit in a 30-day bin (Settings, Backups) before they are removed for good.
- Admins see the last backup, can run one on demand, and can download any backup as a plain `.json.gz` (Settings, Backups). Download one each month and keep it outside Vercel, for example in Google Drive.
- Neon's own instant restore covers the last 6 hours on the free plan.

**Keep `BACKUP_KEY` in a password manager.** Vercel can't show a sensitive variable again, and encrypted backups can't be opened without it. Downloaded `.json.gz` copies don't need the key.

**To restore a GitHub dump** (`pgdump/*.dump.age` in the B2 bucket): download it, then
```bash
age --decrypt -i age-identity.txt -o niyyah.dump niyyah.dump.age
pg_restore --no-owner --no-privileges --dbname "postgres://...new-branch..." niyyah.dump
```

**To restore an app backup** (into a fresh Neon branch first, check it, then point the app at it):
```bash
npm install
BACKUP_KEY=... npx tsx scripts/restore.ts backup.nyb --to "postgres://...new-branch..."
# or, from an admin download (no key needed):
npx tsx scripts/restore.ts niyyah-2026-12-09-21-30.json.gz --to "postgres://..."
```
The script applies migrations, refuses to write into a database that already has users unless you add `--wipe`, restores every table in one transaction, and keeps ticket numbers counting on.
