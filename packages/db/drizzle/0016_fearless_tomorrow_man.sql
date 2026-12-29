CREATE TABLE "notification_configs" (
	"user_id" text PRIMARY KEY NOT NULL,
	"telegram_chat_id" text,
	"remind_before_guard" boolean DEFAULT true NOT NULL,
	"notify_auto_absen_outcome" boolean DEFAULT true NOT NULL,
	"lead_minutes" integer DEFAULT 180 NOT NULL,
	"interval_minutes" integer DEFAULT 30 NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "notification_configs_lead_minutes_range" CHECK ("notification_configs"."lead_minutes" >= 15 AND "notification_configs"."lead_minutes" <= 360),
	CONSTRAINT "notification_configs_interval_minutes_range" CHECK ("notification_configs"."interval_minutes" >= 5 AND "notification_configs"."interval_minutes" <= 180)
);
--> statement-breakpoint
CREATE TABLE "telegram_link_tokens" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "telegram_link_tokens_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
ALTER TABLE "notification_configs" ADD CONSTRAINT "notification_configs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "telegram_link_tokens" ADD CONSTRAINT "telegram_link_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "telegram_link_tokens_user_id_idx" ON "telegram_link_tokens" USING btree ("user_id");