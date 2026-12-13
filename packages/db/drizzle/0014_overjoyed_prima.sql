CREATE TABLE "auto_absen_retry_state" (
	"user_id" text NOT NULL,
	"date" date NOT NULL,
	"attempts_completed" integer NOT NULL,
	"scheduled_at" timestamp with time zone NOT NULL,
	"next_attempt_at" timestamp with time zone NOT NULL,
	CONSTRAINT "auto_absen_retry_state_user_id_date_pk" PRIMARY KEY("user_id","date"),
	CONSTRAINT "auto_absen_retry_state_attempts_valid" CHECK ("auto_absen_retry_state"."attempts_completed" > 0 AND "auto_absen_retry_state"."attempts_completed" < 3)
);
--> statement-breakpoint
ALTER TABLE "auto_absen_retry_state" ADD CONSTRAINT "auto_absen_retry_state_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "auto_absen_retry_state_date_due_idx" ON "auto_absen_retry_state" USING btree ("date","next_attempt_at");