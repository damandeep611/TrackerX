"use server";

import { and, desc, eq, gt, gte, sql, type SQL } from "drizzle-orm";
import type { SkillLinkedTime, SkillSession, SkillSessions } from "@/types/skillDashboardTypes";
import { db } from "@/db/drizzle";
import { skillTask, timeLog, trackerDays, trackerTasks } from "@/db/schema/schema";
import { requireUser } from "@/lib/require-user";
import { getOwnedSkill, NotFoundError } from "@/lib/ownership";
import { skillTime } from "@/lib/skill-time";
import { getUserToday } from "@/lib/user-today";
import { parseInput, zId } from "@/lib/validation";
import {
  buildProjectInsights,
  dateKey,
  HISTORY_WEEKS,
  lastNDays,
  type SkillHistory,
  type SkillInsights,
} from "@/lib/insights";
import { recentPace } from "@/lib/forecast";

/** Today tasks with logged time that count toward the skill (join tracker_days for the owner check). */
const linkedTo = (skillId: string, userId: string) =>
  and(eq(trackerTasks.skillId, skillId), eq(trackerDays.userId, userId), gt(trackerTasks.actualMinutes, 0));

/** Trend, streak and totals for one skill, and the last 13 weeks by task for the forecast chart (4 queries in parallel). */
export async function getSkillInsights(skillId: string): Promise<SkillInsights & SkillHistory> {
  const userId = await requireUser();
  skillId = parseInput(zId, skillId);
  if (!(await getOwnedSkill(skillId, userId))) throw new NotFoundError("Skill");

  const today = await getUserToday();
  const todayKey = dateKey(today);
  const keys = lastNDays(HISTORY_WEEKS * 7, today);
  const time = skillTime(userId, skillId);
  /** The day, or "before" for anything older than the chart. */
  const bucket = (day: SQL) => sql<string>`case when ${day} < ${sql.raw(`'${keys[0]}'`)} then 'before' else ${day} end`;
  const ownDay = bucket(sql`to_char(${timeLog.logged_date}, 'YYYY-MM-DD')`);
  const linkedDay = bucket(sql`to_char(${trackerDays.date}, 'YYYY-MM-DD')`);

  const [daily, [totals], own, linked] = await Promise.all([
    db
      .select({ day: time.day, minutes: sql<number>`sum(${time.minutes})`.mapWith(Number) })
      .from(time)
      .where(gte(time.day, keys[0]))
      .groupBy(time.day),
    db
      .select({
        minutes: sql<number>`coalesce(sum(${time.minutes}), 0)`.mapWith(Number),
        last: sql<string | null>`max(${time.day})`,
      })
      .from(time),
    db
      .select({
        id: skillTask.id,
        title: skillTask.title,
        tags: skillTask.tags,
        day: ownDay,
        minutes: sql<number>`sum(${timeLog.minutes})`.mapWith(Number),
      })
      .from(timeLog)
      .innerJoin(skillTask, eq(skillTask.id, timeLog.task_id))
      .where(and(eq(timeLog.skill_id, skillId), eq(timeLog.user_id, userId)))
      .groupBy(skillTask.id, ownDay),
    db
      .select({
        title: trackerTasks.title,
        tag: trackerTasks.skillTag,
        day: linkedDay,
        minutes: sql<number>`sum(${trackerTasks.actualMinutes})`.mapWith(Number),
      })
      .from(trackerTasks)
      .innerJoin(trackerDays, eq(trackerDays.id, trackerTasks.dayId))
      .where(linkedTo(skillId, userId))
      .groupBy(trackerTasks.title, trackerTasks.skillTag, linkedDay),
  ]);

  // Time dated after today (logged in another time zone) counts as today's, so every part adds up to the total.
  const byDay = new Map<string, number>();
  for (const r of daily) {
    const day = r.day > todayKey ? todayKey : r.day;
    byDay.set(day, (byDay.get(day) ?? 0) + r.minutes);
  }
  const weekOf = new Map(keys.map((k, i) => [k, Math.floor(i / 7)]));
  const parts = new Map<string, SkillHistory["parts"][number]>();
  const add = (key: string, title: string, tags: string[], day: string, minutes: number) => {
    const part = parts.get(key) ?? { title, tags, before: 0, weeks: Array<number>(HISTORY_WEEKS).fill(0) };
    if (day === "before") part.before += minutes;
    else part.weeks[weekOf.get(day) ?? HISTORY_WEEKS - 1] += minutes;
    parts.set(key, part);
  };
  for (const r of own) add(r.id, r.title, r.tags ?? [], r.day, r.minutes);
  for (const r of linked) add(JSON.stringify([r.title, r.tag]), r.title, r.tag ? [r.tag] : [], r.day, r.minutes);

  return {
    ...buildProjectInsights(byDay, totals, today),
    weeks: Array.from({ length: HISTORY_WEEKS }, (_, i) => {
      const days = keys.slice(i * 7, i * 7 + 7);
      return { start: days[0], end: days[6], minutes: days.reduce((a, d) => a + (byDay.get(d) ?? 0), 0) };
    }),
    parts: [...parts.values()],
    pace: recentPace(byDay, todayKey),
  };
}

/** Most sessions the skill page's Sessions tab loads (newest first). */
const SESSIONS_LIMIT = 200;

/**
 * The skill's time entries, newest first, with their task's title, plus the all-time
 * count. A linked Today task is one entry per day, however often time was added.
 */
export async function getSkillSessions(skillId: string): Promise<SkillSessions> {
  const userId = await requireUser();
  skillId = parseInput(zId, skillId);
  if (!(await getOwnedSkill(skillId, userId))) throw new NotFoundError("Skill");

  const mine = and(eq(timeLog.skill_id, skillId), eq(timeLog.user_id, userId));
  const time = skillTime(userId, skillId);
  const [rows, linked, [count]] = await Promise.all([
    db
      .select({
        id: timeLog.id,
        minutes: timeLog.minutes,
        date: sql<string>`to_char(${timeLog.logged_date}, 'YYYY-MM-DD')`,
        taskTitle: skillTask.title,
        at: timeLog.tracked_at,
      })
      .from(timeLog)
      .innerJoin(skillTask, eq(skillTask.id, timeLog.task_id))
      .where(mine)
      .orderBy(desc(timeLog.logged_date), desc(timeLog.tracked_at))
      .limit(SESSIONS_LIMIT),
    db
      .select({
        id: trackerTasks.id,
        minutes: sql<number>`${trackerTasks.actualMinutes}`.mapWith(Number),
        date: trackerDays.date,
        taskTitle: trackerTasks.title,
        at: trackerTasks.createdAt,
      })
      .from(trackerTasks)
      .innerJoin(trackerDays, eq(trackerDays.id, trackerTasks.dayId))
      .where(linkedTo(skillId, userId))
      .orderBy(desc(trackerDays.date), desc(trackerTasks.createdAt))
      .limit(SESSIONS_LIMIT),
    db
      .select({
        count: sql<number>`count(*)`.mapWith(Number),
        minutes: sql<number>`coalesce(sum(${time.minutes}), 0)`.mapWith(Number),
      })
      .from(time),
  ]);
  const sessions: SkillSession[] = [
    ...rows.map((r) => ({ ...r, source: "skill" as const })),
    ...linked.map((r) => ({ ...r, source: "today" as const })),
  ]
    .sort((a, b) => b.date.localeCompare(a.date) || b.at.getTime() - a.at.getTime())
    .slice(0, SESSIONS_LIMIT)
    .map(({ id, minutes, date, taskTitle, source }) => ({ id, minutes, date, taskTitle, source }));
  return { sessions, count: count?.count ?? 0, minutes: count?.minutes ?? 0 };
}

/** Time from Today tasks linked to the skill, per title and tag (a task carried over several days is one row). */
export async function getSkillLinkedTime(skillId: string): Promise<SkillLinkedTime[]> {
  const userId = await requireUser();
  skillId = parseInput(zId, skillId);

  const minutes = sql<number>`sum(${trackerTasks.actualMinutes})`.mapWith(Number);
  return db
    .select({ title: trackerTasks.title, tag: trackerTasks.skillTag, minutes })
    .from(trackerTasks)
    .innerJoin(trackerDays, eq(trackerDays.id, trackerTasks.dayId))
    .where(linkedTo(skillId, userId))
    .groupBy(trackerTasks.title, trackerTasks.skillTag)
    .orderBy(desc(minutes));
}
