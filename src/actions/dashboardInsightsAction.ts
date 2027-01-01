"use server";

import { gte, sql } from "drizzle-orm";
import { db } from "@/db/drizzle";
import { recentPace } from "@/lib/forecast";
import { dateKey, HISTORY_WEEKS, lastNDays, type DashboardInsights } from "@/lib/insights";
import { requireUser } from "@/lib/require-user";
import { skillTime } from "@/lib/skill-time";
import { getUserToday } from "@/lib/user-today";

/** Each skill's time per day over the last 13 weeks, its last day and its pace, for the Overview (2 queries in parallel). */
export async function getDashboardInsights(): Promise<DashboardInsights> {
  const userId = await requireUser();

  const now = await getUserToday();
  const today = dateKey(now);
  const from = lastNDays(HISTORY_WEEKS * 7, now)[0];

  // The skills' own logs + Today tasks linked to them. Days are "YYYY-MM-DD", so they compare as text.
  const time = skillTime(userId);
  const [daily, lastLogged] = await Promise.all([
    db
      .select({ skillId: time.skillId, day: time.day, minutes: sql<number>`sum(${time.minutes})`.mapWith(Number) })
      .from(time)
      .where(gte(time.day, from))
      .groupBy(time.skillId, time.day),
    db
      .select({ skillId: time.skillId, last: sql<string>`max(${time.day})` })
      .from(time)
      .groupBy(time.skillId),
  ]);

  const skills: DashboardInsights["skills"] = {};
  for (const r of lastLogged) {
    skills[r.skillId] = { days: {}, lastLogged: r.last, pace: { weeklyMinutes: 0, runDays: 0 } };
  }
  for (const r of daily) {
    const days = skills[r.skillId]?.days;
    if (!days) continue;
    // Time dated after today (logged in another time zone) counts as today's.
    const day = r.day > today ? today : r.day;
    days[day] = (days[day] ?? 0) + r.minutes;
  }
  for (const s of Object.values(skills)) s.pace = recentPace(new Map(Object.entries(s.days)), today);

  return { today, skills };
}
