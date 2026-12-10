CREATE TABLE "log_rotation_entries" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"activity_log" text NOT NULL,
	"lesson_learned" text NOT NULL,
	"obstacles" text NOT NULL,
	"position" integer NOT NULL,
	"used" boolean DEFAULT false NOT NULL,
	"used_at" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "log_rotation_entries_used_at_matches_used" CHECK (("log_rotation_entries"."used" = true) OR ("log_rotation_entries"."used_at" IS NULL))
);
--> statement-breakpoint
ALTER TABLE "log_rotation_entries" ADD CONSTRAINT "log_rotation_entries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "log_rotation_entries_user_position_idx" ON "log_rotation_entries" USING btree ("user_id","position");