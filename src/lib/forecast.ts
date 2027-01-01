import { dateKey, daysBetween, formatHours } from "@/lib/insights";

/**
 * The skill page's finish date, in two ways: where the recent pace leads
 * (`skillForecast`) and where a plan leads (`planFinish`). Pure, no DB access.
 * Every result is a whole number of days and the date that many days from today,
 * so the number, the date and the chart can't disagree.
 */

/** More than this many days without time: on hold, so no forecast. */
export const HOLD_DAYS = 10;
/** More than this many: abandoned. */
export const ABANDONED_DAYS = 30;
/** Further away than this, a date says nothing: "more than 5 years". */
export const MAX_FORECAST_DAYS = 5 * 365;
/** The pace looks back this far. */
const PACE_DAYS = 28;
/** A run shorter than this gives a guess, not a pace. */
const EARLY_DAYS = 14;

const addDays = (key: string, days: number) => dateKey(new Date(Date.parse(`${key}T00:00:00Z`) + days * 86_400_000));

/**
 * Minutes a week since the current run of work began, over the last 4 weeks at
 * most. A run ends where the skill was on hold, so the first log after a long
 * break isn't spread over the empty weeks before it; neither is a new skill's.
 * A run counts as a week at least: one good day is not seven.
 */
export function recentPace(byDay: ReadonlyMap<string, number>, today: string): { weeklyMinutes: number; runDays: number } {
  const active = [...byDay]
    .filter(([day, minutes]) => minutes > 0 && day <= today)
    .map(([day, minutes]) => ({ ago: daysBetween(day, today), minutes }))
    .sort((a, b) => a.ago - b.ago);
  if (active.length === 0 || active[0].ago > HOLD_DAYS) return { weeklyMinutes: 0, runDays: 0 };

  let start = active[0].ago;
  let minutes = 0;
  for (const d of active) {
    if (d.ago - start > HOLD_DAYS) break;
    start = d.ago;
    if (d.ago < PACE_DAYS) minutes += d.minutes;
  }
  const runDays = Math.min(start + 1, PACE_DAYS);
  return { weeklyMinutes: (minutes / Math.max(runDays, 7)) * 7, runDays };
}

/** Whole days until `minutes` are done; null without a pace or past MAX_FORECAST_DAYS. */
export function daysAtPace(minutes: number, weeklyMinutes: number): number | null {
  if (minutes <= 0) return 0;
  if (!(weeklyMinutes > 0)) return null;
  // The small step back keeps 14.000000000000002 from becoming 15.
  const days = Math.max(1, Math.ceil((minutes / weeklyMinutes) * 7 - 1e-6));
  return days <= MAX_FORECAST_DAYS ? days : null;
}

export type SkillForecast =
  | { state: "reached"; overMinutes: number }
  /** Nothing logged yet. */
  | { state: "new"; remainingMinutes: number }
  | { state: "hold" | "abandoned"; remainingMinutes: number; quietDays: number; lastLogged: string }
  | {
      state: "active";
      remainingMinutes: number;
      weeklyMinutes: number;
      /** Null = more than 5 years away. */
      days: number | null;
      date: string | null;
      /** Days the pace rests on, while that's under two weeks. */
      earlyDays: number | null;
    };

export function skillForecast(input: {
  today: string;
  totalMinutes: number;
  targetHours: number;
  lastLogged: string | null;
  pace: { weeklyMinutes: number; runDays: number };
}): SkillForecast {
  const { today, totalMinutes, targetHours, lastLogged, pace } = input;
  const remainingMinutes = targetHours * 60 - totalMinutes;
  if (remainingMinutes <= 0) return { state: "reached", overMinutes: totalMinutes - targetHours * 60 };
  if (totalMinutes <= 0 || !lastLogged) return { state: "new", remainingMinutes };

  const quietDays = Math.max(0, daysBetween(lastLogged, today));
  if (quietDays > HOLD_DAYS) {
    return { state: quietDays > ABANDONED_DAYS ? "abandoned" : "hold", remainingMinutes, quietDays, lastLogged };
  }
  const days = daysAtPace(remainingMinutes, pace.weeklyMinutes);
  return {
    state: "active",
    remainingMinutes,
    weeklyMinutes: pace.weeklyMinutes,
    days,
    date: days === null ? null : addDays(today, days),
    earlyDays: pace.runDays < EARLY_DAYS ? pace.runDays : null,
  };
}

/* ------------------------------- Plan a finish ------------------------------ */

/** Times a week: every day, Monday to Friday, or three spread over the week. */
export type PlanRhythm = 7 | 5 | 3;
export const PLAN_STEP = 5;
export const MIN_PLAN_MINUTES = 5;
/** Same as the longest single entry. */
export const MAX_PLAN_MINUTES = 180;

const weekday = (key: string) => new Date(`${key}T00:00:00Z`).getUTCDay();
const isWorkday = (dow: number) => dow !== 0 && dow !== 6;

/** How many planned sessions fall in the next `days` days, starting tomorrow. */
export function sessionsWithin(days: number, rhythm: PlanRhythm, today: string): number {
  if (days <= 0) return 0;
  if (rhythm !== 5) return Math.ceil((rhythm * days) / 7);
  const from = weekday(today);
  let count = Math.floor(days / 7) * 5;
  for (let i = 1; i <= days % 7; i++) if (isWorkday((from + i) % 7)) count++;
  return count;
}

/** Days from today to the `n`th session. */
function dayOfSession(n: number, rhythm: PlanRhythm, today: string): number {
  if (rhythm !== 5) return Math.floor(((n - 1) * 7) / rhythm) + 1;
  const from = weekday(today);
  const weeks = Math.floor((n - 1) / 5);
  let left = n - weeks * 5;
  let day = weeks * 7;
  while (left > 0) if (isWorkday((from + ++day) % 7)) left--;
  return day;
}

/** When the work is done with `minutes` each time, starting tomorrow. `days` and `date` are null past 5 years. */
export function planFinish(
  remainingMinutes: number,
  minutes: number,
  rhythm: PlanRhythm,
  today: string
): { sessions: number; days: number | null; date: string | null } {
  const sessions = Math.max(1, Math.ceil(remainingMinutes / minutes));
  const days = dayOfSession(sessions, rhythm, today);
  return days > MAX_FORECAST_DAYS ? { sessions, days: null, date: null } : { sessions, days, date: addDays(today, days) };
}

/** Minutes each time to be done by `date`, rounded up to 5; null when that's over 3h a time (or no session fits before it). */
export function minutesForDate(remainingMinutes: number, rhythm: PlanRhythm, today: string, date: string): number | null {
  const sessions = sessionsWithin(daysBetween(today, date), rhythm, today);
  if (sessions === 0) return null;
  const minutes = Math.max(MIN_PLAN_MINUTES, Math.ceil(remainingMinutes / sessions / PLAN_STEP) * PLAN_STEP);
  return minutes <= MAX_PLAN_MINUTES ? minutes : null;
}

/** The first month ends (up to `count`) the plan can reach, each with its time; ones that ask for the same time are left out. */
export function planDates(
  remainingMinutes: number,
  rhythm: PlanRhythm,
  today: string,
  count = 3
): { date: string; minutes: number }[] {
  const out: { date: string; minutes: number }[] = [];
  const [year, month] = today.split("-").map(Number);
  for (let i = 0; out.length < count; i++) {
    const date = dateKey(new Date(Date.UTC(year, month + i, 0)));
    if (daysBetween(today, date) > MAX_FORECAST_DAYS) break;
    const minutes = minutesForDate(remainingMinutes, rhythm, today, date);
    if (minutes === null || minutes === out.at(-1)?.minutes) continue;
    out.push({ date, minutes });
    if (minutes === MIN_PLAN_MINUTES) break; // later dates can't ask for less
  }
  return out;
}

/* --------------------------------- In words --------------------------------- */

/** "73 days", then "14 months" past a year and "2.5 years" past two: a far date isn't known to the day. */
export function daysInWords(days: number): { value: string; unit: string } {
  if (days <= 365) return { value: String(days), unit: days === 1 ? "day" : "days" };
  const months = Math.round(days / 30.4375);
  if (months < 24) return { value: String(months), unit: "months" };
  return { value: String(Math.round((days / 365.25) * 10) / 10), unit: "years" };
}

/** "7 Mar 2027"; only the month past a year. */
export function finishDate(date: string, today: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", {
    ...(daysBetween(today, date) <= 365 ? { day: "numeric" } : {}),
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** "20 Dec". */
export const dayMonth = (key: string) =>
  new Date(`${key}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** A skill's hours, which can run to 100,000: "62.5h", "1,240h". */
export const hoursInWords = (minutes: number) => formatHours(minutes).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

/** Minutes in words with nothing rounded down to "0m": "under 1m", "25m", "3.6h". */
export function paceInWords(minutes: number): string {
  if (minutes < 1) return "under 1m";
  const whole = Math.round(minutes);
  if (whole < 60) return `${whole}m`;
  return `${Math.round(minutes / 6) / 10}h`;
}
