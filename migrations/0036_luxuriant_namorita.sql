ALTER TABLE "skillcard" ADD COLUMN "tags" text[];--> statement-breakpoint
ALTER TABLE "tracker_backlog" ADD COLUMN "skill_id" uuid;--> statement-breakpoint
ALTER TABLE "tracker_backlog" ADD COLUMN "skill_tag" text;--> statement-breakpoint
ALTER TABLE "tracker_tasks" ADD COLUMN "skill_id" uuid;--> statement-breakpoint
ALTER TABLE "tracker_tasks" ADD COLUMN "skill_tag" text;--> statement-breakpoint
ALTER TABLE "tracker_tomorrow" ADD COLUMN "skill_id" uuid;--> statement-breakpoint
ALTER TABLE "tracker_tomorrow" ADD COLUMN "skill_tag" text;--> statement-breakpoint
ALTER TABLE "tracker_backlog" ADD CONSTRAINT "tracker_backlog_skill_id_skillcard_id_fk" FOREIGN KEY ("skill_id") REFERENCES "public"."skillcard"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tracker_tasks" ADD CONSTRAINT "tracker_tasks_skill_id_skillcard_id_fk" FOREIGN KEY ("skill_id") REFERENCES "public"."skillcard"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tracker_tomorrow" ADD CONSTRAINT "tracker_tomorrow_skill_id_skillcard_id_fk" FOREIGN KEY ("skill_id") REFERENCES "public"."skillcard"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "tracker_tasks_skill_idx" ON "tracker_tasks" USING btree ("skill_id");