import { dateRange, mondayOf, shiftDate } from "@/lib/tracker";
import { HISTORY_WEEKS } from "@/lib/insights";
import type { TrackerDaySummary } from "@/types/tracker";

/**
 * The Overview's numbers, from the days of Today (`getTrackerHistory`) and the
 * skills' minutes per day (`getDashboardInsights`). Weeks run Monday to Sunday.
 * Pure, no DB access.
 */

export type DaysByDate = ReadonlyMap<string, TrackerDaySummary>;
type MinutesByDay = Readonly<Record<string, number>>;

/** Days in Hours per day, and behind the averages. */
export const OVERVIEW_DAYS = 14;

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** The seven days of the week `date` is in, Monday first. */
export const weekDays = (date: string) => dateRange(7, shiftDate(mondayOf(date), 6));

/** The last 13 weeks, oldest first, each Monday to Sunday (this week's last days are still to come). */
export function monthsGrid(today: string): string[][] {
  const first = shiftDate(mondayOf(today), -(HISTORY_WEEKS - 1) * 7);
  return Array.from({ length: HISTORY_WEEKS }, (_, w) => Array.from({ length: 7 }, (_, d) => shiftDate(first, w * 7 + d)));
}

/** A skill's minutes in each of the last `count` weeks, oldest first, this one last. */
export function minutesByWeek(days: MinutesByDay, today: string, count: number): number[] {
  return Array.from({ length: count }, (_, i) => sum(weekDays(shiftDate(today, (i - count + 1) * 7)).map((d) => days[d] ?? 0)));
}

/** A running total by the end of each day. */
export function runningTotal(minutes: number[]): number[] {
  let total = 0;
  return minutes.map((m) => (total += m));
}

/**
 * What a day held by `minute` (of the browser's day). Time entered later that day is
 * left out; time without an entry, or entered on another day, has no clock time and counts.
 */
function minutesBy(day: TrackerDaySummary | undefined, minute: number): number {
  if (!day) return 0;
  let later = 0;
  for (const log of day.tasks.flatMap((t) => t.logs)) {
    const at = new Date(log.loggedAt);
    const sameDay =
      at.getFullYear() === Number(day.date.slice(0, 4)) &&
      at.getMonth() + 1 === Number(day.date.slice(5, 7)) &&
      at.getDate() === Number(day.date.slice(8));
    if (sameDay && at.getHours() * 60 + at.getMinutes() > minute) later += log.minutes;
  }
  return Math.max(0, day.actualMinutes - later);
}

export interface WeekSoFar {
  /** Total by the end of each day, Monday up to today. */
  current: number[];
  /** Total by the end of each day last week. */
  last: number[];
  minutes: number;
  lastMinutes: number;
  /** Last week's total by this weekday and time; null until the browser's clock is known. */
  lastByNow: number | null;
}

export function weekSoFar(byDate: DaysByDate, today: string, nowMinute: number | null): WeekSoFar {
  const logged = (d: string) => byDate.get(d)?.actualMinutes ?? 0;
  const current = runningTotal(weekDays(today).filter((d) => d <= today).map(logged));
  const last = runningTotal(weekDays(shiftDate(today, -7)).map(logged));
  const daysBefore = current.length - 1;
  return {
    current,
    last,
    minutes: current[daysBefore],
    lastMinutes: last[6],
    lastByNow:
      nowMinute === null
        ? null
        : (last[daysBefore - 1] ?? 0) + minutesBy(byDate.get(shiftDate(today, -7)), nowMinute),
  };
}

export interface RecentDays {
  /** Logged minutes on a day with a plan; null without one. */
  average: number | null;
  done: number;
  tasks: number;
  /** Time set aside (the day's window), and what was logged on those days. */
  available: number;
  loggedOfAvailable: number;
}

/** The 14 days before today. Today is left out: a day that has just begun would pull everything down. */
export function recentDays(byDate: DaysByDate, today: string): RecentDays {
  const days = dateRange(OVERVIEW_DAYS, shiftDate(today, -1)).flatMap((d) => byDate.get(d) ?? []);
  const planned = days.filter((d) => d.total > 0);
  const windowed = days.filter((d) => d.availableMinutes);
  return {
    average: planned.length ? sum(planned.map((d) => d.actualMinutes)) / planned.length : null,
    done: sum(planned.map((d) => d.done)),
    tasks: sum(planned.map((d) => d.total)),
    available: sum(windowed.map((d) => d.availableMinutes ?? 0)),
    loggedOfAvailable: sum(windowed.map((d) => d.actualMinutes)),
  };
}

/** Round hours for a chart's grid lines: at most four, the last one at or above `minutes`. */
export function hourLines(minutes: number): number[] {
  const hours = Math.max(minutes / 60, 1);
  const step = [0.5, 1, 2, 5, 10, 20, 50].find((s) => hours / s <= 4) ?? 50;
  return Array.from({ length: Math.ceil(hours / step) }, (_, i) => (i + 1) * step);
}

/**
 * The ruler under a skill: one tick per hour, or a rounder amount so a small target still
 * has some ticks and a big one at most 120. `tall` = every how many ticks one stands taller.
 */
export function skillTicks(targetHours: number, minutes: number): { count: number; lit: number; tall: number } {
  const target = Math.max(targetHours, 0.25);
  let step = target < 5 ? 0.25 : target < 20 ? 0.5 : 1;
  for (let size = 1; target / step > 120; size *= 10) step = [2, 5, 10].map((n) => n * size).find((n) => target / n <= 120) ?? size * 10;
  const count = Math.ceil(target / step);
  const hours = minutes / 60;
  // A tick lights once its middle is logged; the first with the first minute, the last with the target.
  const lit = hours >= target ? count : Math.min(count - 1, Math.round(hours / step));
  return { count, lit: minutes > 0 ? Math.max(1, lit) : 0, tall: step === 1 ? 20 : 10 };
}
