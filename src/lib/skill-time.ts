import "server-only";

import { and, eq, gt, isNotNull, sql } from "drizzle-orm";
import { unionAll } from "drizzle-orm/pg-core";
import { db } from "@/db/drizzle";
import { timeLog, trackerDays, trackerTasks } from "@/db/schema/schema";

/**
 * All time that counts toward skills, as a subquery of { skillId, day, minutes }:
 * the skill pages' own logs plus the logged time of Today tasks linked to a skill
 * (on their day). Every skill total reads from here, so linked time is never
 * copied. Internal helper: callers pass the verified user id.
 */
export function skillTime(userId: string, skillId?: string) {
  return unionAll(
    db
      .select({
        skillId: sql<string>`${timeLog.skill_id}`.as("skill_id"),
        day: sql<string>`to_char(${timeLog.logged_date}, 'YYYY-MM-DD')`.as("day"),
        minutes: sql<number>`${timeLog.minutes}`.as("minutes"),
      })
      .from(timeLog)
      .where(and(eq(timeLog.user_id, userId), skillId ? eq(timeLog.skill_id, skillId) : undefined)),
    db
      .select({
        skillId: sql<string>`${trackerTasks.skillId}`.as("skill_id"),
        day: sql<string>`to_char(${trackerDays.date}, 'YYYY-MM-DD')`.as("day"),
        minutes: sql<number>`${trackerTasks.actualMinutes}`.as("minutes"),
      })
      .from(trackerTasks)
      .innerJoin(trackerDays, eq(trackerDays.id, trackerTasks.dayId))
      .where(
        and(
          eq(trackerDays.userId, userId),
          gt(trackerTasks.actualMinutes, 0),
          skillId ? eq(trackerTasks.skillId, skillId) : isNotNull(trackerTasks.skillId)
        )
      )
  ).as("skill_time");
}
