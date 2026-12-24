"use server";

import { gte, sql } from "drizzle-orm";
import { db } from "@/db/drizzle";
import { requireUser } from "@/lib/require-user";
import { skillTime } from "@/lib/skill-time";
import { getUserToday } from "@/lib/user-today";
import {
  lastNDays,
  summarize,
  type DashboardInsights,
  type SkillActivity,
} from "@/lib/insights";

const HISTORY_DAYS = 365;
const SKILL_DAYS = 14;

/**
 * Everything the home dashboard's insight widgets need, in three grouped
 * queries run in parallel: per-day totals (1 year, for streaks/consistency/
 * week-over-week), per-skill per-day totals (14 days) and each skill's last log.
 */
export async function getDashboardInsights(): Promise<DashboardInsights> {
  const userId = await requireUser();

  const now = await getUserToday();
  const keys = lastNDays(HISTORY_DAYS, now);
  const skillKeys = keys.slice(-SKILL_DAYS);

  // The skills' own logs + Today tasks linked to them. Days are "YYYY-MM-DD", so they compare as text.
  const time = skillTime(userId);
  const minutes = sql<number>`sum(${time.minutes})`.mapWith(Number);

  const [daily, skillDaily, lastLogged] = await Promise.all([
    db
      .select({ day: time.day, minutes })
      .from(time)
      .where(gte(time.day, keys[0]))
      .groupBy(time.day),
    db
      .select({ skillId: time.skillId, day: time.day, minutes })
      .from(time)
      .where(gte(time.day, skillKeys[0]))
      .groupBy(time.skillId, time.day),
    db
      .select({
        skillId: time.skillId,
        last: sql<string>`max(${time.day})`,
      })
      .from(time)
      .groupBy(time.skillId),
  ]);

  const summary = summarize(new Map(daily.map((r) => [r.day, r.minutes])), now, HISTORY_DAYS);

  const skills: Record<string, SkillActivity> = {};
  const ensure = (id: string) =>
    (skills[id] ??= { minutes7d: 0, daily14: skillKeys.map(() => 0), lastLogged: null });
  const dayIndex = new Map(skillKeys.map((k, i) => [k, i]));
  for (const r of skillDaily) {
    const idx = dayIndex.get(r.day);
    if (idx === undefined) continue;
    const s = ensure(r.skillId);
    s.daily14[idx] += r.minutes;
    if (idx >= SKILL_DAYS - 7) s.minutes7d += r.minutes;
  }
  for (const r of lastLogged) ensure(r.skillId).lastLogged = r.last;

  return { ...summary, skills };
}
