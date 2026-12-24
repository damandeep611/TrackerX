import "server-only";

import { eq } from "drizzle-orm";
import { db } from "@/db/drizzle";
import { userSettings } from "@/db/schema/schema";
import { toAccent, toFill } from "@/lib/appearance";
import { DEFAULT_SETTINGS, type UserSettings } from "@/types/settings";

const cols = {
  usualHoursOn: userSettings.usualHoursOn,
  usualFrom: userSettings.usualFrom,
  usualMinutes: userSettings.usualMinutes,
  showSandboxes: userSettings.showSandboxes,
  showNote: userSettings.showNote,
  showStartTimes: userSettings.showStartTimes,
  accent: userSettings.accent,
  fillStyle: userSettings.fillStyle,
};

export async function readSettings(userId: string): Promise<UserSettings> {
  const [row] = await db.select(cols).from(userSettings).where(eq(userSettings.userId, userId)).limit(1);
  return row ? { ...row, accent: toAccent(row.accent), fillStyle: toFill(row.fillStyle) } : DEFAULT_SETTINGS;
}

type DayWindow = { availableFrom: number | null; availableMinutes: number | null };

/** The window a new day starts with: the usual hours when they're on, otherwise none. Past days never get one. */
export async function defaultWindow(userId: string, date: string, today: string): Promise<DayWindow> {
  if (date < today) return { availableFrom: null, availableMinutes: null };
  const s = await readSettings(userId);
  return s.usualHoursOn
    ? { availableFrom: s.usualFrom, availableMinutes: s.usualMinutes }
    : { availableFrom: null, availableMinutes: null };
}
