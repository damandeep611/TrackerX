CREATE TABLE "tracker_backlog" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"title" text NOT NULL,
	"estimate_minutes" integer,
	"added_on" date NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "tracker_days" ADD COLUMN "closed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "tracker_tomorrow" ADD COLUMN "carried_from" date;--> statement-breakpoint
ALTER TABLE "tracker_tomorrow" ADD COLUMN "source_task_id" uuid;--> statement-breakpoint
ALTER TABLE "tracker_backlog" ADD CONSTRAINT "tracker_backlog_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "tracker_backlog_user_created_idx" ON "tracker_backlog" USING btree ("user_id","created_at");--> statement-breakpoint
ALTER TABLE "tracker_tomorrow" ADD CONSTRAINT "tracker_tomorrow_source_task_id_tracker_tasks_id_fk" FOREIGN KEY ("source_task_id") REFERENCES "public"."tracker_tasks"("id") ON DELETE set null ON UPDATE no action;