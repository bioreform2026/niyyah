ALTER TYPE "public"."metric" ADD VALUE 'milestone';--> statement-breakpoint
ALTER TABLE "objectives" ADD COLUMN "niyyah" text;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "estimate" double precision;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "timer_started_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "niyyah" text;