CREATE TABLE "siapkerja_accounts" (
	"user_id" text PRIMARY KEY NOT NULL,
	"siapkerja_username" text NOT NULL,
	"encrypted_password" text NOT NULL,
	"last_verified_at" timestamp with time zone NOT NULL,
	"fullname" text NOT NULL,
	"mitra" text,
	"position" text,
	"participant_id" text,
	"start_date" text,
	"end_date" text,
	"company_address" text,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "siapkerja_accounts_username_not_blank" CHECK (length(btrim("siapkerja_accounts"."siapkerja_username")) > 0),
	CONSTRAINT "siapkerja_accounts_encrypted_password_not_blank" CHECK (length(btrim("siapkerja_accounts"."encrypted_password")) > 0)
);
--> statement-breakpoint
ALTER TABLE "siapkerja_accounts" ADD CONSTRAINT "siapkerja_accounts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;