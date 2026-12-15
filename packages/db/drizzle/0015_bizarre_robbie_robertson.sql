ALTER TABLE "siapkerja_accounts" ADD COLUMN "encrypted_access_token" text;--> statement-breakpoint
ALTER TABLE "siapkerja_accounts" ADD COLUMN "access_token_expires_at" timestamp with time zone;