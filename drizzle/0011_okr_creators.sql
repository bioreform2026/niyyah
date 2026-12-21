ALTER TABLE "key_results" ADD COLUMN "creator_id" uuid;--> statement-breakpoint
ALTER TABLE "objectives" ADD COLUMN "creator_id" uuid;--> statement-breakpoint
ALTER TABLE "key_results" ADD CONSTRAINT "key_results_creator_id_users_id_fk" FOREIGN KEY ("creator_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "objectives" ADD CONSTRAINT "objectives_creator_id_users_id_fk" FOREIGN KEY ("creator_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
UPDATE "objectives" SET "creator_id" = "owner_id" WHERE "creator_id" IS NULL;
--> statement-breakpoint
UPDATE "key_results" kr SET "creator_id" = o."owner_id" FROM "objectives" o WHERE kr."objective_id" = o."id" AND kr."creator_id" IS NULL;
