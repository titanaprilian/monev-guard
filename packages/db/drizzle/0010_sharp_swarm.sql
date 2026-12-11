CREATE TABLE "guard_configs" (
	"user_id" text PRIMARY KEY NOT NULL,
	"auto_absen" boolean DEFAULT false NOT NULL,
	"clock_in_time" text DEFAULT '08:00' NOT NULL,
	"off_days" text[] DEFAULT ARRAY['saturday', 'sunday']::text[] NOT NULL,
	"skip_national_holidays" boolean DEFAULT true NOT NULL,
	"location" text,
	"latitude" double precision,
	"longitude" double precision,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "guard_configs_clock_in_time_format" CHECK ("guard_configs"."clock_in_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
	CONSTRAINT "guard_configs_off_days_valid" CHECK ("guard_configs"."off_days" <@ ARRAY['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']::text[]),
	CONSTRAINT "guard_configs_latitude_range" CHECK ("guard_configs"."latitude" IS NULL OR ("guard_configs"."latitude" >= -90 AND "guard_configs"."latitude" <= 90)),
	CONSTRAINT "guard_configs_longitude_range" CHECK ("guard_configs"."longitude" IS NULL OR ("guard_configs"."longitude" >= -180 AND "guard_configs"."longitude" <= 180)),
	CONSTRAINT "guard_configs_coordinates_paired" CHECK (("guard_configs"."latitude" IS NULL) = ("guard_configs"."longitude" IS NULL))
);
--> statement-breakpoint
ALTER TABLE "guard_configs" ADD CONSTRAINT "guard_configs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;