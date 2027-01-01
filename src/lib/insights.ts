/**
 * Pure helpers for skill and sandbox insights (shared by the server actions
 * and the client widgets; no DB access here).
 *
 * Days are calendar date keys ("YYYY-MM-DD"). Time logs store the user's local
 * date as `logged_date` at UTC midnight, and the server works out the user's
 * "today" from the `tz` cookie (lib/user-today.ts), passed in as a Date at UTC
 * midnight. So all date math here runs on UTC getters.
 */

export type DayBucket = { date: string; minutes: number };

/** A skill on the Overview. */
export type SkillActivity = {
  /** Minutes per day over the last HISTORY_WEEKS weeks, days with time only. */
  days: Record<string, number>;
  /** Most recent day with time, or null if never logged. */
  lastLogged: string | null;
  /** See `recentPace` in lib/forecast.ts. */
  pace: { weeklyMinutes: number; runDays: number };
};

export type DashboardInsights = {
  today: string;
  skills: Record<string, SkillActivity>;
};

/** Trend, consistency and streak of one skill or sandbox. */
export type ActivitySummary = {
  today: string;
  hasAnyLogs: boolean;
  /** Last 28 days, oldest → newest (zero-filled). */
  daily28: DayBucket[];
  last7: { minutes: number; prevMinutes: number; daily: number[] };
  consistency: {
    windowDays: number;
    activeDays: number;
    prevActiveDays: number;
    /** Active days per 7-day chunk of the window, oldest → newest. */
    weekly: number[];
  };
  streak: { current: number; best: number; activeToday: boolean };
};

export const CONSISTENCY_WINDOW = 28;

export function dateKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** The last `n` UTC date keys ending at `today`, oldest → newest. */
export function lastNDays(n: number, today: Date = new Date()): string[] {
  const end = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  return Array.from({ length: n }, (_, i) => dateKey(new Date(end - (n - 1 - i) * 86_400_000)));
}

/** Whole days from `from` to `to` (both date keys). */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/**
 * Current + longest run of consecutive active days over `days` (oldest → newest,
 * ending today). The current streak stays alive until today ends, so a streak
 * that ended yesterday still counts (with `activeToday: false`).
 */
export function computeStreak(days: number[]) {
  let best = 0;
  let run = 0;
  for (const m of days) {
    run = m > 0 ? run + 1 : 0;
    best = Math.max(best, run);
  }
  const activeToday = (days.at(-1) ?? 0) > 0;
  let current = 0;
  for (let i = days.length - (activeToday ? 1 : 2); i >= 0 && days[i] > 0; i--) current++;
  return { current, best, activeToday };
}

/** Builds the insight summary from per-day totals (minutes by date key). */
export function summarize(
  minutesByDay: Map<string, number>,
  today: Date = new Date(),
  historyDays = 365
): ActivitySummary {
  const keys = lastNDays(historyDays, today);
  const series = keys.map((k) => minutesByDay.get(k) ?? 0);
  const w = CONSISTENCY_WINDOW;
  const window = series.slice(-w);
  const prevWindow = series.slice(-2 * w, -w);
  const active = (xs: number[]) => xs.filter((m) => m > 0).length;

  return {
    today: keys.at(-1)!,
    hasAnyLogs: series.some((m) => m > 0),
    daily28: keys.slice(-w).map((date, i) => ({ date, minutes: window[i] })),
    last7: {
      minutes: sum(series.slice(-7)),
      prevMinutes: sum(series.slice(-14, -7)),
      daily: series.slice(-7),
    },
    consistency: {
      windowDays: w,
      activeDays: active(window),
      prevActiveDays: active(prevWindow),
      weekly: Array.from({ length: w / 7 }, (_, i) => active(window.slice(i * 7, i * 7 + 7))),
    },
    streak: computeStreak(series),
  };
}

/** { value: "3.5", unit: "h" } or { value: "45", unit: "m" } under an hour. */
export function splitHours(minutes: number): { value: string; unit: "h" | "m" } {
  if (minutes < 60) return { value: String(Math.round(minutes)), unit: "m" };
  const h = Math.round((minutes / 60) * 10) / 10;
  return { value: Number.isInteger(h) ? String(h) : h.toFixed(1), unit: "h" };
}

/** "45m", "3h", "3.5h". */
export function formatHours(minutes: number): string {
  const { value, unit } = splitHours(minutes);
  return value + unit;
}

/** Signed % change, or undefined when there's no baseline to compare with. */
export function percentChange(current: number, previous: number): number | undefined {
  if (previous <= 0) return undefined;
  return ((current - previous) / previous) * 100;
}

/* -------------------------------------------------------------------------- */
/* Skill page                                                                 */
/* -------------------------------------------------------------------------- */

export type SkillInsights = ActivitySummary & {
  totalMinutes: number;
  lastLogged: string | null;
  /** Rolling 7-day blocks ending today (8 blocks), oldest → newest. */
  weekly: { start: string; end: string; minutes: number }[];
};

/** What the skill page's chart reads beside the insights. */
export type SkillHistory = {
  /** The last HISTORY_WEEKS rolling 7-day blocks ending today, oldest → newest. */
  weeks: { start: string; end: string; minutes: number }[];
  /** The same blocks per task (linked Today tasks by title and tag), and its time before them. */
  parts: { title: string; tags: string[]; before: number; weeks: number[] }[];
  /** See `recentPace` in lib/forecast.ts. */
  pace: { weeklyMinutes: number; runDays: number };
};
export const HISTORY_WEEKS = 13;

/** Days of history behind SkillInsights: 8 weekly blocks, also covers the 2×28-day consistency comparison. */
export const INSIGHTS_WINDOW_DAYS = 56;

/**
 * Builds the per-project insights (used by skills and sandboxes) from minutes
 * per day over the last INSIGHTS_WINDOW_DAYS plus all-time totals.
 */
export function buildProjectInsights(
  byDay: Map<string, number>,
  totals: { minutes: number; last: string | null } | undefined,
  today: Date
): SkillInsights {
  const keys = lastNDays(INSIGHTS_WINDOW_DAYS, today);
  const series = keys.map((k) => byDay.get(k) ?? 0);
  const weekly = Array.from({ length: INSIGHTS_WINDOW_DAYS / 7 }, (_, i) => ({
    start: keys[i * 7],
    end: keys[i * 7 + 6],
    minutes: sum(series.slice(i * 7, i * 7 + 7)),
  }));
  return {
    ...summarize(byDay, today, INSIGHTS_WINDOW_DAYS),
    totalMinutes: totals?.minutes ?? 0,
    lastLogged: totals?.last ?? null,
    weekly,
  };
}
