CREATE TABLE "clock_in_logs" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"date" date NOT NULL,
	"mode" text NOT NULL,
	"outcome" text NOT NULL,
	"reason" text,
	"log_rotation_entry_id" text,
	"monev_attendance_id" text,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "clock_in_logs_mode_valid" CHECK ("clock_in_logs"."mode" IN ('manual', 'override')),
	CONSTRAINT "clock_in_logs_outcome_valid" CHECK ("clock_in_logs"."outcome" IN ('succeeded', 'skipped', 'failed'))
);
--> statement-breakpoint
ALTER TABLE "clock_in_logs" ADD CONSTRAINT "clock_in_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clock_in_logs" ADD CONSTRAINT "clock_in_logs_log_rotation_entry_id_log_rotation_entries_id_fk" FOREIGN KEY ("log_rotation_entry_id") REFERENCES "public"."log_rotation_entries"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "clock_in_logs_user_date_created_idx" ON "clock_in_logs" USING btree ("user_id","date","created_at");