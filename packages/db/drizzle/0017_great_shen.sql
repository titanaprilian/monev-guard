CREATE TABLE "clock_in_reminder_states" (
	"user_id" text NOT NULL,
	"local_date" date NOT NULL,
	"last_notified_at" timestamp with time zone,
	"sent_count" integer DEFAULT 0 NOT NULL,
	"clocked_in_detected_at" timestamp with time zone,
	CONSTRAINT "clock_in_reminder_states_user_id_local_date_pk" PRIMARY KEY("user_id","local_date"),
	CONSTRAINT "clock_in_reminder_states_sent_count_non_negative" CHECK ("clock_in_reminder_states"."sent_count" >= 0)
);
--> statement-breakpoint
ALTER TABLE "clock_in_reminder_states" ADD CONSTRAINT "clock_in_reminder_states_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "clock_in_reminder_states_local_date_idx" ON "clock_in_reminder_states" USING btree ("local_date");