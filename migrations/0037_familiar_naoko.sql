CREATE TABLE "user_settings" (
	"user_id" text PRIMARY KEY NOT NULL,
	"usual_hours_on" boolean DEFAULT false NOT NULL,
	"usual_from" integer DEFAULT 540 NOT NULL,
	"usual_minutes" integer DEFAULT 540 NOT NULL,
	"show_sandboxes" boolean DEFAULT true NOT NULL,
	"show_note" boolean DEFAULT true NOT NULL,
	"show_start_times" boolean DEFAULT true NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "user_settings" ADD CONSTRAINT "user_settings_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;