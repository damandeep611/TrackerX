ALTER TABLE "tracker_tasks" ADD COLUMN "block_taps" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "user_settings" ADD COLUMN "accent" text DEFAULT 'green' NOT NULL;--> statement-breakpoint
ALTER TABLE "user_settings" ADD COLUMN "fill_style" text DEFAULT 'light' NOT NULL;