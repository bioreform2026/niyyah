ALTER TABLE "attachments" ADD COLUMN "offsite_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "backup_runs" ADD COLUMN "offsite" text;