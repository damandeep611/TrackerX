"use server";

import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/drizzle";
import { trackerDays, userSettings } from "@/db/schema/schema";
import { ACCENT_KEYS, FILL_KEYS } from "@/lib/appearance";
import { overLimit } from "@/lib/rate-limit";
import { requireUser } from "@/lib/require-user";
import { readSettings } from "@/lib/user-settings";
import { getUserToday } from "@/lib/user-today";
import { tryParseInput } from "@/lib/validation";
import type { UserSettings } from "@/types/settings";
import { MAX_AVAILABLE_MINUTES } from "@/types/tracker";

export async function getSettings(): Promise<UserSettings> {
  return readSettings(await requireUser());
}

const patchInput = z
  .object({
    usualHoursOn: z.boolean(),
    usualFrom: z.number().int().min(0).max(1439),
    usualMinutes: z.number().int().min(1).max(MAX_AVAILABLE_MINUTES),
    showSandboxes: z.boolean(),
    showNote: z.boolean(),
    showStartTimes: z.boolean(),
    accent: z.enum(ACCENT_KEYS),
    fillStyle: z.enum(FILL_KEYS),
  })
  .partial()
  .strict();

/** Saves the changed settings. Usual hours also fill today's window when it has none yet. */
export async function updateSettings(
  input: z.input<typeof patchInput>
): Promise<{ success: true } | { success: false; error: string }> {
  const userId = await requireUser();
  const busy = await overLimit(userId);
  if (busy) return busy;
  const data = tryParseInput(patchInput, input);
  if (!data) return { success: false, error: "Invalid input" };
  const patch = Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined));
  if (Object.keys(patch).length === 0) return { success: true };

  const today = (await getUserToday()).toISOString().slice(0, 10);
  await db.transaction(async (tx) => {
    const [saved] = await tx
      .insert(userSettings)
      .values({ userId, ...patch })
      .onConflictDoUpdate({ target: userSettings.userId, set: { ...patch, updatedAt: new Date() } })
      .returning();
    const hoursChanged = "usualHoursOn" in patch || "usualFrom" in patch || "usualMinutes" in patch;
    if (!hoursChanged || !saved.usualHoursOn) return;
    await tx
      .update(trackerDays)
      .set({ availableFrom: saved.usualFrom, availableMinutes: saved.usualMinutes, updatedAt: new Date() })
      .where(
        and(
          eq(trackerDays.userId, userId),
          eq(trackerDays.date, today),
          isNull(trackerDays.availableFrom),
          isNull(trackerDays.availableMinutes),
          isNull(trackerDays.closedAt)
        )
      );
  });
  return { success: true };
}
