ALTER TABLE "projects" ALTER COLUMN "color" SET DEFAULT '#0B7A5E';--> statement-breakpoint
ALTER TABLE "objectives" ADD COLUMN "scope" text DEFAULT 'team' NOT NULL;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "hours" double precision DEFAULT 0 NOT NULL;