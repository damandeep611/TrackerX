CREATE TABLE "tracker_task_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"task_id" uuid NOT NULL,
	"minutes" integer NOT NULL,
	"logged_at" timestamp with time zone DEFAULT now() NOT NULL,
	"from_done" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
ALTER TABLE "tracker_task_logs" ADD CONSTRAINT "tracker_task_logs_task_id_tracker_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."tracker_tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "tracker_task_logs_task_logged_idx" ON "tracker_task_logs" USING btree ("task_id","logged_at");