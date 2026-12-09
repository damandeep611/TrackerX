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
};

/**
 * Builds sequential ring segments starting at `start` (minutes from midnight):
 * first all logged actuals in task order, then remaining planned work for
 * unfinished tasks. Splits any segment crossing `start + available`.
 */
export function buildClockSegments(
  tasks: TrackerTask[],
  start: number,
  available: number | null
): ClockSegment[] {
  const raw: Array<{ from: number; to: number; kind: "logged" | "planned"; done: boolean }> = [];
  let cursor = start;

  for (const t of tasks) {
    const actual = t.actualMinutes ?? 0;
    if (actual > 0) {
      raw.push({ from: cursor, to: cursor + actual, kind: "logged", done: t.done });
      cursor += actual;
    }
  }

  for (const t of tasks) {
    if (t.done) continue;
    const rest = Math.max(0, (t.estimateMinutes ?? 0) - (t.actualMinutes ?? 0));
    if (rest > 0) {
      raw.push({ from: cursor, to: cursor + rest, kind: "planned", done: false });
      cursor += rest;
    }
  }

  if (available === null) {
    return raw.map((s) => ({ ...s, over: false }));
  }

  const windowEnd = start + available;
  const out: ClockSegment[] = [];
  for (const seg of raw) {
    if (seg.to <= windowEnd) {
      out.push({ ...seg, over: false });
    } else if (seg.from >= windowEnd) {
      out.push({ ...seg, over: true });
    } else {
      out.push({ ...seg, to: windowEnd, over: false });
      out.push({ ...seg, from: windowEnd, over: true });
    }
  }
  return out;
}

export function dayClockNumbers(
  day: TrackerDay,
  nowMinute: number | null
): {
  logged: number;
  planned: number;
  workLeft: number;
  windowLeft: number | null;
  overBy: number | null;
} {
  let logged = 0;
  let planned = 0;
  let workLeft = 0;

  for (const t of day.tasks) {
    const est = t.estimateMinutes ?? 0;
    const act = t.actualMinutes ?? 0;
    logged += act;
    planned += t.done ? act : Math.max(est, act);
    if (!t.done) {
      workLeft += Math.max(0, est - act);
    }
  }

  const available = day.availableMinutes;
  const start = day.availableFrom ?? DEFAULT_WINDOW_START;
  if (nowMinute === null || available === null) {
    return { logged, planned, workLeft, windowLeft: null, overBy: null };
  }

  const effectiveNow =
    start + available > 1440 && nowMinute < start ? nowMinute + 1440 : nowMinute;
  const windowLeft = Math.max(0, start + available - effectiveNow);
  const overBy = workLeft - windowLeft;

  return { logged, planned, workLeft, windowLeft, overBy };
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
  const available = day.availableMinutes;
  if (available === null) return null;
  const start = day.availableFrom ?? DEFAULT_WINDOW_START;
  const windowEnd = start + available;
  const effectiveNow = windowEnd > 1440 && nowMinute < start ? nowMinute + 1440 : nowMinute;

  const remaining = (t: TrackerTask) => Math.max(0, (t.estimateMinutes ?? 0) - (t.actualMinutes ?? 0));
  let left = windowEnd - effectiveNow - (current ? remaining(current) : 0);

  let count = 0;
  for (const t of upNext) {
    if (t.estimateMinutes === null) break;
    const need = remaining(t);
    if (need > left) break;
    left -= need;
    count++;
  }
  // Past the end of the window nothing fits, even a task with no time left on it.
  if (windowEnd - effectiveNow <= 0) count = 0;
  return { count, windowEnd };
}

/** Whether the day can be shown on a 12-hour dial without wrapping. */
export function fitsTwelveHours(
  start: number,
  available: number | null,
  segments: ClockSegment[]
): boolean {
  if (available !== null && available > 720) return false;
  return segments.every((seg) => seg.to <= start + 720);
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
