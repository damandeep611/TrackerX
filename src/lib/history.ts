import { buildClockSegments, DEFAULT_WINDOW_START, minuteOfDay } from "@/lib/day-clock";
import { mondayOf, shiftDate } from "@/lib/tracker";
import type { TrackerDaySummary, TrackerHistoryTask } from "@/types/tracker";

/**
 * The History page's days and sums, from the days of Today (`getTrackerHistory`).
 * Everything can be counted for one skill only. Pure, no DB access.
 */

/** Time of tasks with no skill. Not a real id, so it can't be one of the user's. */
export const NO_SKILL = "none";
/** A skill's id, `NO_SKILL`, or null for everything. */
export type HistoryFilter = string | null;

/** Logged time where it happened, in minutes of the day. */
export interface HistoryMark {
  from: number;
  to: number;
  /** Index of the task in the day. */
  task: number;
  skill: string;
}

export interface HistoryDay {
  date: string;
  /** Null when nothing was planned. */
  day: TrackerDaySummary | null;
  marks: HistoryMark[];
  /** The hours set aside for the day. */
  window: { from: number; to: number } | null;
}

/** The hours every row is drawn against. */
export interface HistoryAxis {
  from: number;
  to: number;
  ticks: number[];
}

export interface HistoryWeek {
  monday: string;
  /** Newest first. */
  days: HistoryDay[];
}

export const skillOf = (task: Pick<TrackerHistoryTask, "skillId">) => task.skillId ?? NO_SKILL;
const counts = (skill: string, filter: HistoryFilter) => filter === null || skill === filter;

/** Every day from the first planned one to today, newest first, in weeks (Monday to Sunday). */
export function historyWeeks(days: readonly TrackerDaySummary[], today: string): HistoryWeek[] {
  const planned = new Map(days.filter((d) => d.date <= today && d.total > 0).map((d) => [d.date, d]));
  const first = [...planned.keys()].sort()[0];
  const weeks: HistoryWeek[] = [];
  for (let date = today; first && date >= first; date = shiftDate(date, -1)) {
    const line = historyDay(date, planned.get(date) ?? null);
    const monday = mondayOf(date);
    const last = weeks.at(-1);
    if (last?.monday === monday) last.days.push(line);
    else weeks.push({ monday, days: [line] });
  }
  return weeks;
}

function historyDay(date: string, day: TrackerDaySummary | null): HistoryDay {
  if (!day) return { date, day, marks: [], window: null };
  const start = day.availableFrom ?? DEFAULT_WINDOW_START;
  // No window here, so a mark isn't cut in two at its edges.
  const marks = buildClockSegments(day.tasks, start, null, { dayDate: date, nowMinute: null })
    .filter((s) => s.kind === "logged")
    .map(({ from, to, task }) => ({ from, to, task, skill: skillOf(day.tasks[task]) }));
  return { date, day, marks, window: day.availableMinutes ? { from: start, to: start + day.availableMinutes } : null };
}

/** The hours anything happened in: whole hours, at least six of them. */
export function historyAxis(days: readonly HistoryDay[]): HistoryAxis {
  const edges = days.flatMap((d) => [...d.marks, ...(d.window ? [d.window] : [])]);
  let from = 7 * 60;
  let to = 22 * 60;
  if (edges.length > 0) {
    from = Math.max(0, Math.floor(Math.min(...edges.map((e) => e.from)) / 60) * 60);
    to = Math.min(1440, Math.ceil(Math.max(...edges.map((e) => e.to)) / 60) * 60);
    if (to - from < 360) to = Math.min(1440, from + 360);
    from = Math.min(from, to - 360);
  }
  const step = to - from > 12 * 60 ? 180 : 120;
  const ticks: number[] = [];
  for (let t = from; t <= to; t += step) ticks.push(t);
  return { from, to, ticks };
}

/** Minutes logged on a day. */
export function loggedOn(line: HistoryDay, filter: HistoryFilter): number {
  return (line.day?.tasks ?? []).reduce((sum, t) => sum + (counts(skillOf(t), filter) ? t.actualMinutes ?? 0 : 0), 0);
}

/** Bin width of the usual hours, in minutes. */
const BIN = 30;
/** "Your busiest hours" is this many hours, and needs this many days with time. */
const PEAK_HOURS = 3;
const PEAK_DAYS = 5;

export interface UsualHours {
  /** Logged time per half hour of the axis, 0 to 1 of the busiest one. */
  bins: number[];
  /** Where the three busiest hours start; null while there are too few days to say. */
  peakFrom: number | null;
}

export function usualHours(days: readonly HistoryDay[], axis: HistoryAxis, filter: HistoryFilter): UsualHours {
  const bins = new Array<number>(Math.ceil((axis.to - axis.from) / BIN)).fill(0);
  let worked = 0;
  for (const d of days) {
    const marks = d.marks.filter((m) => counts(m.skill, filter));
    if (marks.length > 0) worked++;
    for (const m of marks) {
      for (let b = 0; b < bins.length; b++) {
        const from = axis.from + b * BIN;
        bins[b] += Math.max(0, Math.min(m.to, from + BIN) - Math.max(m.from, from));
      }
    }
  }
  const top = Math.max(...bins);
  let peakFrom: number | null = null;
  if (top > 0 && worked >= PEAK_DAYS) {
    const width = (PEAK_HOURS * 60) / BIN;
    let best = 0;
    for (let b = 0; b + width <= bins.length; b++) {
      const sum = bins.slice(b, b + width).reduce((a, v) => a + v, 0);
      if (sum > best) {
        best = sum;
        peakFrom = axis.from + b * BIN;
      }
    }
  }
  return { bins: bins.map((v) => (top > 0 ? v / top : 0)), peakFrom };
}
export const PEAK_MINUTES = PEAK_HOURS * 60;

export interface HistoryEntry {
  /** Index of the task in the day. */
  task: number;
  title: string;
  done: boolean;
  skill: string;
  minutes: number;
  estimate: number | null;
  /** When its first entry began; null for time without one, or no time at all. */
  at: number | null;
}

/** A day's tasks: those with time in the order they were started, then the ones that got none. */
export function historyEntries({ date, day }: HistoryDay): { worked: HistoryEntry[]; untouched: HistoryEntry[] } {
  const all = (day?.tasks ?? []).map((t, task) => {
    // An entry added on another day says nothing about when the work was done.
    const ends = t.logs.map((l) => ({ end: minuteOfDay(l.loggedAt, date), minutes: l.minutes }));
    const starts = ends.filter((l) => l.end >= 0 && l.end <= 1440).map((l) => l.end - l.minutes);
    return {
      task,
      title: t.title,
      done: t.done,
      skill: skillOf(t),
      minutes: t.actualMinutes ?? 0,
      estimate: t.estimateMinutes,
      at: starts.length > 0 ? Math.max(0, Math.min(...starts)) : null,
    };
  });
  return {
    worked: all.filter((t) => t.minutes > 0).sort((a, b) => (a.at ?? Infinity) - (b.at ?? Infinity) || a.task - b.task),
    untouched: all.filter((t) => t.minutes === 0),
  };
}
