import type { TrackerDay, TrackerTask } from "@/types/tracker";

export const DEFAULT_WINDOW_START = 9 * 60; // used only when availableFrom is null

export type DialMode = "24h" | "12h";
export const DIAL_SPAN: Record<DialMode, number> = { "24h": 1440, "12h": 720 };

export type ClockSegment = {
  from: number;
  to: number;
  kind: "logged" | "planned";
  /** Logged time that belongs to a finished task (planned time is never done). */
  done: boolean;
  over: boolean;
  /** Which of the given tasks this is (its index). */
  task: number;
};

/** Minutes from the day's local midnight to an ISO timestamp (can be < 0 or ≥ 1440). */
export function minuteOfDay(iso: string, dayDate: string): number {
  const [y, m, d] = dayDate.split("-").map(Number);
  const midnight = new Date(y, m - 1, d).getTime();
  return Math.round((Date.parse(iso) - midnight) / 60000);
}

type Interval = { from: number; to: number };

/** Places `minutes` from `from` onwards, stepping around `taken` (kept sorted, updated in place). */
function packAround(taken: Interval[], from: number, minutes: number): Interval[] {
  const pieces: Interval[] = [];
  let pos = from;
  let left = minutes;
  while (left > 0) {
    const inside = taken.find((t) => t.from <= pos && pos < t.to);
    if (inside) {
      pos = inside.to;
      continue;
    }
    const next = taken.find((t) => t.from > pos);
    const len = Math.min(left, next ? next.from - pos : left);
    pieces.push({ from: pos, to: pos + len });
    pos += len;
    left -= len;
  }
  for (const p of pieces) taken.push(p);
  taken.sort((a, b) => a.from - b.from);
  return pieces;
}

/**
 * Ring segments for a day.
 * - Logged time is drawn where it happened: each log ends at the moment it was
 *   entered. If two overlap, the newer keeps its end and the older moves before it.
 * - Logged minutes with no log (tasks from before logs existed) are packed from
 *   the window start, around the placed ones.
 * - Planned work (unfinished tasks' remaining estimates) is packed from now
 *   (or the window start, if later) on today, and from the window start on other days.
 * - Anything outside the window is marked `over`.
 */
export function buildClockSegments(
  tasks: ReadonlyArray<Pick<TrackerTask, "logs" | "actualMinutes" | "done" | "estimateMinutes">>,
  start: number,
  available: number | null,
  { dayDate, nowMinute }: { dayDate: string; nowMinute: number | null }
): ClockSegment[] {
  type Raw = Interval & { kind: "logged" | "planned"; done: boolean; task: number };
  const raw: Raw[] = [];
  const taken: Interval[] = [];

  // 1. Logs, newest first, so the newest keeps its end time.
  const placed: Array<{ end: number; minutes: number; done: boolean; task: number }> = [];
  const unplaced: Array<{ minutes: number; done: boolean; task: number }> = [];
  for (const [task, t] of tasks.entries()) {
    let sum = 0;
    for (const log of t.logs) {
      const end = minuteOfDay(log.loggedAt, dayDate);
      if (end < -1440 || end > 2880) continue; // entered on a far-off day: treat as unplaced
      placed.push({ end, minutes: log.minutes, done: t.done, task });
      sum += log.minutes;
    }
    const rest = (t.actualMinutes ?? 0) - sum;
    if (rest > 0) unplaced.push({ minutes: rest, done: t.done, task });
  }
  placed.sort((a, b) => b.end - a.end);
  let cursor = Infinity;
  for (const p of placed) {
    const to = Math.min(p.end, cursor);
    const from = to - p.minutes;
    raw.push({ from, to, kind: "logged", done: p.done, task: p.task });
    taken.push({ from, to });
    cursor = from;
  }
  taken.sort((a, b) => a.from - b.from);

  // 2. Logged time with no timestamp.
  for (const u of unplaced) {
    for (const piece of packAround(taken, start, u.minutes)) raw.push({ ...piece, kind: "logged", done: u.done, task: u.task });
  }

  // 3. Planned work.
  let plannedFrom = start;
  if (nowMinute !== null) {
    const windowEnd = start + (available ?? 0);
    const effectiveNow = windowEnd > 1440 && nowMinute < start ? nowMinute + 1440 : nowMinute;
    plannedFrom = Math.max(start, effectiveNow);
  }
  for (const [task, t] of tasks.entries()) {
    if (t.done) continue;
    const rest = Math.max(0, (t.estimateMinutes ?? 0) - (t.actualMinutes ?? 0));
    if (rest > 0) {
      for (const piece of packAround(taken, plannedFrom, rest)) raw.push({ ...piece, kind: "planned", done: false, task });
    }
  }

  raw.sort((a, b) => a.from - b.from);
  if (available === null) return raw.map((s) => ({ ...s, over: false }));

  // 4. Split at the window edges.
  const windowEnd = start + available;
  const out: ClockSegment[] = [];
  for (const seg of raw) {
    const cuts = [seg.from, ...[start, windowEnd].filter((c) => c > seg.from && c < seg.to), seg.to];
    for (let i = 0; i < cuts.length - 1; i++) {
      const from = cuts[i];
      const to = cuts[i + 1];
      out.push({ ...seg, from, to, over: from < start || to > windowEnd });
    }
  }
  return out;
}

/** Totals of a day: time logged, and planned (a finished task counts what it took). */
export function dayClockNumbers(day: Pick<TrackerDay, "tasks">): { logged: number; planned: number } {
  let logged = 0;
  let planned = 0;
  for (const t of day.tasks) {
    const act = t.actualMinutes ?? 0;
    logged += act;
    planned += t.done ? act : Math.max(t.estimateMinutes ?? 0, act);
  }
  return { logged, planned };
}

const remaining = (t: TrackerTask) => Math.max(0, (t.estimateMinutes ?? 0) - (t.actualMinutes ?? 0));

/** When the work left can start and the window ends, in minutes that keep counting past midnight. */
function windowAhead(day: Pick<TrackerDay, "availableFrom" | "availableMinutes">, nowMinute: number, busy: boolean) {
  const available = day.availableMinutes;
  if (available === null) return { begin: nowMinute, end: null };
  const start = day.availableFrom ?? DEFAULT_WINDOW_START;
  const end = start + available;
  const now = end > 1440 && nowMinute < start && nowMinute + 1440 < end ? nowMinute + 1440 : nowMinute;
  // Before the window opens the plan starts with it, unless a task is already going.
  return { begin: busy ? now : Math.max(now, start), end };
}

export type DayPlan = {
  /**
   * Open tasks in the order they'd be done. `at` = when each would start (null
   * once a task before it has no estimate); `earliest` counts those as 0.
   */
  items: { id: string; at: number | null; earliest: number; minutes: number }[];
  workLeft: number;
  /** When the estimated work would be done, started now and done in one go. */
  finish: number;
  windowEnd: number | null;
  /** Minutes until the window ends; null = no window. */
  timeLeft: number | null;
};

/** The rest of today, task by task: the current one first, then Up next in order. */
export function planAhead(
  day: Pick<TrackerDay, "availableFrom" | "availableMinutes">,
  current: TrackerTask | null,
  upNext: TrackerTask[],
  nowMinute: number
): DayPlan {
  const { begin, end } = windowAhead(day, nowMinute, current !== null);
  let pos = begin;
  let known = true;
  const items = (current ? [current, ...upNext] : upNext).map((t) => {
    const minutes = remaining(t);
    const item = { id: t.id, at: known ? pos : null, earliest: pos, minutes };
    pos += minutes;
    if (t.estimateMinutes === null && t !== current) known = false;
    return item;
  });
  return {
    items,
    workLeft: pos - begin,
    finish: pos,
    windowEnd: end,
    timeLeft: end === null ? null : Math.max(0, end - begin),
  };
}

/**
 * How many Up next tasks still fit before the window ends, counting from now.
 * The Now task's unfinished part comes off first; tasks are taken in order and
 * the run stops at the first one without an estimate or the first that doesn't fit.
 * Null when no window is set (no marker then).
 */
export function fitInWindow(
  day: Pick<TrackerDay, "availableFrom" | "availableMinutes">,
  current: TrackerTask | null,
  upNext: TrackerTask[],
  nowMinute: number
): { count: number; windowEnd: number } | null {
  const { begin, end: windowEnd } = windowAhead(day, nowMinute, current !== null);
  if (windowEnd === null) return null;
  let left = windowEnd - begin - (current ? remaining(current) : 0);

  let count = 0;
  for (const t of upNext) {
    if (t.estimateMinutes === null) break;
    const need = remaining(t);
    if (need > left) break;
    left -= need;
    count++;
  }
  // Past the end of the window nothing fits, even a task with no time left on it.
  if (windowEnd - begin <= 0) count = 0;
  return { count, windowEnd };
}

/** Whether the day fits a 12-hour dial: the window and every segment within one 12h span. */
export function fitsTwelveHours(
  start: number,
  available: number | null,
  segments: ClockSegment[]
): boolean {
  if (available !== null && available > 720) return false;
  const lo = Math.min(start, ...segments.map((s) => s.from));
  const hi = Math.max(start + (available ?? 0), ...segments.map((s) => s.to));
  return hi - lo <= 720;
}

/** Minute of the day -> angle in degrees (0 = top, clockwise). */
export function minuteToAngle(minute: number, mode: DialMode = "24h"): number {
  const span = DIAL_SPAN[mode];
  return ((((minute % span) + span) % span) / span) * 360;
}

/** Wraps any minute offset into "09:05" (24h) or "9:05 am" (12h). */
export function formatClock(minute: number, mode: DialMode = "24h"): string {
  const m = ((Math.round(minute) % 1440) + 1440) % 1440;
  const hh = Math.floor(m / 60);
  const mm = String(m % 60).padStart(2, "0");
  if (mode === "24h") {
    return `${String(hh).padStart(2, "0")}:${mm}`;
  }
  const period = hh >= 12 ? "pm" : "am";
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${h12}:${mm} ${period}`;
}
