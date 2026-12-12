ALTER TABLE "guard_configs" ALTER COLUMN "clock_in_time" SET DEFAULT '17:00';--> statement-breakpoint
UPDATE "guard_configs" SET "clock_in_time" = '17:00', "updated_at" = now() WHERE "clock_in_time"::time < '17:00'::time;--> statement-breakpoint
UPDATE "guard_configs" SET "clock_in_time" = '23:00', "updated_at" = now() WHERE "clock_in_time"::time > '23:00'::time;--> statement-breakpoint
ALTER TABLE "guard_configs" ADD CONSTRAINT "guard_configs_clock_in_time_window" CHECK ("guard_configs"."clock_in_time"::time BETWEEN '17:00'::time AND '23:00'::time);