"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/drizzle";
import { timeLog } from "@/db/schema/schema";
import { overLimit } from "@/lib/rate-limit";
import { requireUser } from "@/lib/require-user";
import { getOwnedTask } from "@/lib/ownership";
import { recomputeSkillHours } from "@/lib/skill-hours";
import { tryParseInput, zId, zLocalDate } from "@/lib/validation";
import { MAX_ENTRY_MINUTES, type NewTimeLog } from "@/types/skillDashboardTypes";

const newTimeLogInput = z.object({
  task_id: zId,
  skill_id: zId,
  // One entry is capped at 3h (owner decision); longer sessions are split.
  minutes: z
    .number()
    .int()
    .min(1)
    .max(MAX_ENTRY_MINUTES, `Max ${MAX_ENTRY_MINUTES / 60}h per entry`),
  // The user's local calendar day.
  logged_date: zLocalDate,
});

/** Log minutes against a task, on the user's local date. */
export async function createTimeLog(
  data: NewTimeLog
): Promise<{ success: true; id: string } | { success: false; error: string }> {
  const userId = await requireUser();
  const busy = await overLimit(userId);
  if (busy) return busy;
  const parsed = newTimeLogInput.safeParse(data);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid time entry" };
  }
  const input = parsed.data;

  try {
    // The task must belong to the caller and to that skill (SEC-05).
    const task = await getOwnedTask(input.task_id, input.skill_id, userId);
    if (!task) return { success: false, error: "Task not found" };

    const [row] = await db
      .insert(timeLog)
      .values({
        task_id: input.task_id,
        user_id: userId,
        skill_id: input.skill_id,
        minutes: input.minutes,
        logged_date: new Date(`${input.logged_date}T00:00:00.000Z`),
        tracked_at: new Date(),
      })
      .returning({ id: timeLog.id });

    await recomputeSkillHours(input.skill_id, userId);
    return { success: true, id: row.id };
  } catch (error) {
    console.error("Failed to create time log:", error);
    return { success: false, error: "Failed to log time" };
  }
}

/** Remove a time entry (used by the "Undo" toast). */
export async function deleteTimeLog(
  timeLogId: string
): Promise<{ success: boolean; error?: string }> {
  const userId = await requireUser();
  const busy = await overLimit(userId);
  if (busy) return busy;
  if (!tryParseInput(zId, timeLogId)) return { success: false, error: "Time log not found" };

  try {
    const [deleted] = await db
      .delete(timeLog)
      .where(and(eq(timeLog.id, timeLogId), eq(timeLog.user_id, userId)))
      .returning({ skillId: timeLog.skill_id });
    if (!deleted) return { success: false, error: "Time log not found" };

    await recomputeSkillHours(deleted.skillId, userId);
    return { success: true };
  } catch (error) {
    console.error("Failed to delete time log:", error);
    return { success: false, error: "Failed to delete time log" };
  }
}
