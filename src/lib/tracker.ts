/**
 * Pure helpers for the daily tracker (shared by client and server).
 */
import { formatDuration, parseDuration } from "@/lib/duration";
import type { BlockTap, EarlierBlock, TrackerDay, TrackerDaySummary, TrackerTask, TrackerTimeLog } from "@/types/tracker";
import { MAX_TRACKER_TASK_MINUTES } from "@/types/tracker";

/**
 * parseDuration plus the way people write it in notes: "1 hour", "1.5 hour",
 * "3hours", "45 min", "1:45 hours", "1 hour 30 min". Null if unreadable.
 */
export function parseTrackerDuration(input: string, max = MAX_TRACKER_TASK_MINUTES): number | null {
  const s = input
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/(hours?|hrs?)/g, "h")
    .replace(/(minutes?|mins?)/g, "m")
    .replace(/^(\d+:[0-5]\d)h$/, "$1");
  const minutes = parseDuration(s);
  if (minutes === null || minutes > max) return null;
  return minutes;
}

/**
 * A time at the end of a new task's title: "Fix auth bug 1h30" → title "Fix
 * auth bug", 90 minutes. It needs a unit (1h30, 1h 30m, 1.5h, 45m, 45 min,
 * 2 hours) and a space before it, so "Read chapter 5" or "Standup at 10:30"
 * stay as typed. Also takes "~1h" and "(1h)". Null when the title doesn't end
 * in a time, the time is over `max`, or nothing would be left of the title.
 */
const TITLE_TIME =
  /\s[~(]?(\d+(?:\.\d+)?\s*(?:h|hrs?|hours?)(?:\s*\d{1,2}\s*(?:m|mins?|minutes?)?)?|\d+\s*(?:m|mins?|minutes?))\)?$/i;

export function splitTitleTime(
  input: string,
  max = MAX_TRACKER_TASK_MINUTES
): { title: string; minutes: number } | null {
  const text = input.trimEnd();
  const m = text.match(TITLE_TIME);
  if (!m || m.index === undefined) return null;
  const minutes = parseTrackerDuration(m[1], max);
  if (minutes === null) return null;
  // Drop a separator left before the time ("Gym - 1h", "Gym, 1h").
  const title = text.slice(0, m.index).replace(/\s*[-–—,·:]$/, "").trim();
  return title ? { title, minutes } : null;
}

const DAY_MINUTES = 24 * 60;

/**
 * Most logged time a day can hold: today, only the time since midnight (time is
 * logged after it happened); a past day, 24h; a future day, nothing.
 * Estimates aren't capped: a plan can be unrealistic, logged time can't.
 */
export function dayLogCap(date: string, today: string, nowMinute: number): number {
  if (date < today) return DAY_MINUTES;
  if (date > today) return 0;
  return Math.max(0, Math.min(DAY_MINUTES, nowMinute));
}

/** Logged time on a day: the sum of its tasks' actual minutes. */
export function dayLogged(tasks: ReadonlyArray<Pick<TrackerTask, "actualMinutes">>): number {
  return tasks.reduce((sum, t) => sum + (t.actualMinutes ?? 0), 0);
}

/** Minutes that can still be logged on a day (never below 0). */
export function dayLogRoom(
  date: string,
  today: string,
  nowMinute: number,
  tasks: ReadonlyArray<Pick<TrackerTask, "actualMinutes">>
): number {
  return Math.max(0, dayLogCap(date, today, nowMinute) - dayLogged(tasks));
}

/** Why an entry was refused: the day has only `room` minutes left to log. */
export function dayFullMessage(room: number, isToday: boolean): string {
  if (room <= 0) return isToday ? "Everything up to now is already logged" : "This day already has 24h logged";
  return isToday
    ? `Only ${formatDuration(room)} of today is left to log so far`
    : `Only ${formatDuration(room)} is left to log on this day`;
}

/** formatDuration, or a placeholder for "not set". */
export function formatMaybe(minutes: number | null | undefined, empty = "—"): string {
  return minutes ? formatDuration(minutes) : empty;
}

export function summarizeDay(day: TrackerDay): TrackerDaySummary {
  let plannedMinutes = 0;
  let actualMinutes = 0;
  let done = 0;
  let estimatedWithActual = 0;
  let actualWithEstimate = 0;
  let carriedOut = 0;
  for (const t of day.tasks) {
    plannedMinutes += t.estimateMinutes ?? 0;
    actualMinutes += t.actualMinutes ?? 0;
    if (t.done) done++;
    else if (t.carry) carriedOut++;
    if (t.estimateMinutes && t.actualMinutes) {
      estimatedWithActual += t.estimateMinutes;
      actualWithEstimate += t.actualMinutes;
    }
  }
  return {
    date: day.date,
    availableMinutes: day.availableMinutes,
    availableFrom: day.availableFrom,
    plannedMinutes,
    actualMinutes,
    done,
    total: day.tasks.length,
    estimatedWithActual,
    actualWithEstimate,
    carriedOut,
    learned: day.learned,
    titles: day.tasks.slice(0, 4).map((t) => t.title),
    tasks: day.tasks.map(({ title, estimateMinutes, actualMinutes, done, logs, skillId }) => ({
      title,
      estimateMinutes,
      actualMinutes,
      done,
      logs,
      skillId,
    })),
  };
}

/** Signed % by which actual time differs from estimates (+18 = 18% longer). Null without data. */
export function estimateDrift(
  rows: Pick<TrackerDaySummary, "estimatedWithActual" | "actualWithEstimate">[]
): number | null {
  let est = 0;
  let act = 0;
  for (const r of rows) {
    est += r.estimatedWithActual;
    act += r.actualWithEstimate;
  }
  if (est === 0) return null;
  return Math.round(((act - est) / est) * 100);
}

/** "YYYY-MM-DD" ± n days (UTC arithmetic on a date key). */
export function shiftDate(key: string, days: number): string {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** The Monday of the week containing `key` (weeks start on Monday). */
export function mondayOf(key: string): string {
  const dow = (new Date(`${key}T00:00:00Z`).getUTCDay() + 6) % 7;
  return shiftDate(key, -dow);
}

/** The `n` date keys ending at `end`, oldest first. */
export function dateRange(n: number, end: string): string[] {
  return Array.from({ length: n }, (_, i) => shiftDate(end, i - n + 1));
}

/** "Monday, 17 November" (UTC, since keys are local dates at UTC midnight). */
export function formatLongDate(key: string): string {
  return new Date(`${key}T00:00:00Z`).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
}

/** "Mon 17 Nov". */
export function formatShortDate(key: string): string {
  return new Date(`${key}T00:00:00Z`).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

/** Whole days from `from` to `to` (date keys); positive when `from` is earlier. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** "today", "yesterday", "3 days ago" (or "1d ago" / "3d ago" when `short`), counted back from `ref`. */
export function daysAgoLabel(from: string, ref: string, short = false): string {
  const n = daysBetween(from, ref);
  if (n <= 0) return "today";
  if (short) return `${n}d ago`;
  return n === 1 ? "yesterday" : `${n} days ago`;
}

/** Why a task with logged time can't move to the backlog (client toast + server error). */
export const BACKLOG_HAS_TIME_MESSAGE =
  "This task has logged time, so it stays on its day. Tick it done or leave it open.";

/** What a carried task brings to the next day: the rest of its estimate (its logged time stays behind). */
export function carriedEstimate(estimate: number | null, actual: number | null): number | null {
  if (estimate === null) return null;
  const rest = estimate - (actual ?? 0);
  return rest > 0 ? rest : estimate;
}

/** "Today", "Yesterday", "Tomorrow" or "Mon 17 Nov". */
export function relativeDayLabel(key: string, today: string): string {
  if (key === today) return "Today";
  if (key === shiftDate(today, -1)) return "Yesterday";
  if (key === shiftDate(today, 1)) return "Tomorrow";
  return formatShortDate(key);
}

/* ------------------------------ time logs -------------------------------- */

/**
 * Logs after the actual time moves from `before` to `after` (minutes):
 * an increase adds one entry stamped `now`; a decrease trims the newest entries first.
 * `undoTap` (a block chip tapped off) takes out the newest entry of exactly that
 * length instead, when there is one, so later time keeps its place on the dial.
 * Mirrors what the server writes, for the optimistic update.
 */
export function adjustLogs(
  logs: TrackerTimeLog[],
  before: number,
  after: number,
  now: string,
  undoTap = false
): TrackerTimeLog[] {
  const delta = after - before;
  if (delta > 0) return [...logs, { minutes: delta, loggedAt: now, fromDone: false }];
  let cut = -delta;
  const out = [...logs];
  const exact = undoTap ? out.findLastIndex((l) => l.minutes === cut) : -1;
  if (exact >= 0) return out.filter((_, i) => i !== exact);
  for (let i = out.length - 1; i >= 0 && cut > 0; i--) {
    const take = Math.min(cut, out[i].minutes);
    cut -= take;
    if (take === out[i].minutes) out.splice(i, 1);
    else out[i] = { ...out[i], minutes: out[i].minutes - take };
  }
  return out;
}

/** Unticking a done task: drop the time the done panel added. */
export function withoutDoneLogs(task: Pick<TrackerTask, "logs" | "actualMinutes">): {
  logs: TrackerTimeLog[];
  actualMinutes: number | null;
} {
  const added = task.logs.filter((l) => l.fromDone).reduce((s, l) => s + l.minutes, 0);
  const actual = Math.max(0, (task.actualMinutes ?? 0) - added);
  return { logs: task.logs.filter((l) => !l.fromDone), actualMinutes: actual > 0 ? actual : null };
}

/**
 * "Break into blocks": the preset's ladder (50 → 50, 40, 30, 20, 10), repeated
 * until it covers the estimate, the last block trimmed to fit. No estimate = one
 * full ladder.
 */
export function blockLadder(preset: number, estimate: number | null): number[] {
  const one: number[] = [];
  for (let m = preset; m >= 10; m -= 10) one.push(m);
  if (!estimate || estimate <= 0) return one;
  const out: number[] = [];
  let sum = 0;
  while (sum < estimate) {
    for (const m of one) {
      if (sum >= estimate) break;
      const b = Math.min(m, estimate - sum);
      out.push(b);
      sum += b;
    }
  }
  return out;
}

type BlockTask = Pick<TrackerTask, "blockSize" | "estimateMinutes" | "actualMinutes" | "blockTaps" | "earlierBlocks">;

/**
 * A task's blocks: the ladder covers earlier days' time plus this day's
 * estimate, so a carried task keeps the chips it had. `earlier` = minutes each
 * block came with (time whose block is gone, after an estimate change, fills
 * from the left); `room` = what this day can still put in it.
 */
function taskLadder(task: BlockTask & { blockSize: number }): { ladder: number[]; earlier: number[]; room: number[] } {
  const before = task.earlierBlocks.reduce((s, b) => s + b.minutes, 0);
  const ladder = blockLadder(task.blockSize, task.estimateMinutes && task.estimateMinutes + before);
  const earlier = ladder.map(() => 0);
  let loose = before;
  const put = (i: number, minutes: number) => {
    const take = Math.min(ladder[i] - earlier[i], minutes);
    earlier[i] += take;
    loose -= take;
  };
  for (const b of task.earlierBlocks) if (b.block < ladder.length) put(b.block, b.minutes);
  for (const i of ladder.keys()) put(i, loose);
  return { ladder, earlier, room: ladder.map((m, i) => m - earlier[i]) };
}

const hasBlocks = (task: BlockTask): task is BlockTask & { blockSize: number } => !!task.blockSize;

/**
 * The taps the logged time still covers. When the time was lowered, the newest
 * taps go first; blocks the ladder no longer has are dropped.
 */
export function keptTaps(task: BlockTask): BlockTap[] {
  if (!hasBlocks(task)) return [];
  const sizes = taskLadder(task).room;
  const kept: BlockTap[] = [];
  let room = task.actualMinutes ?? 0;
  let full = false;
  for (const tap of task.blockTaps) {
    const size = sizes[tap.block];
    if (!size || kept.some((k) => k.block === tap.block)) continue;
    if (tap.minutes > 0) {
      full ||= size > room;
      if (full) continue;
      room -= size;
    }
    kept.push(tap);
  }
  return kept;
}

/**
 * Minutes in each block: tapped blocks are full, the rest of the time fills the
 * others from the left, blocks held open (a tap of 0 minutes) last. `over` =
 * time past the whole ladder.
 */
function fillBlocks(ladder: number[], taps: BlockTap[], actual: number): { filled: number[]; over: number } {
  const filled = ladder.map(() => 0);
  let loose = actual;
  for (const t of taps) {
    if (t.minutes === 0) continue;
    filled[t.block] = ladder[t.block];
    loose -= ladder[t.block];
  }
  const held = taps.filter((t) => t.minutes === 0).map((t) => t.block);
  for (const i of [...ladder.keys()].filter((i) => !held.includes(i)).concat(held)) {
    const take = Math.min(ladder[i] - filled[i], loose);
    filled[i] += take;
    loose -= take;
  }
  return { filled, over: loose };
}

export interface BlockState {
  minutes: number;
  done: boolean;
  /** Minutes already in it (= `minutes` when done), earlier days included. */
  filled: number;
  /** Filled on earlier days: it stays ticked and can't be tapped. */
  locked: boolean;
  /** What tapping it does: log (open) or take back (done) this many minutes. */
  tapMinutes: number;
  /** `blockTaps` after the tap. */
  tapsAfter: BlockTap[];
  /** Tapping it completes the last open block. */
  finishes: boolean;
  /** False for a done block when time past the blocks would fill it straight back up. */
  canTap: boolean;
}

/**
 * Every block of a task, in ladder order. A tapped block is done wherever it
 * stands; the rest of the logged time (quick add, the time cell) fills the open
 * blocks from the left.
 */
export function blockStates(task: BlockTask): BlockState[] {
  if (!hasBlocks(task)) return [];
  const { ladder, earlier, room } = taskLadder(task);
  const actual = task.actualMinutes ?? 0;
  const taps = keptTaps(task);
  const { filled, over } = fillBlocks(room, taps, actual);
  const isDone = (i: number) => filled[i] === room[i];
  const tapped = (i: number) => taps.find((t) => t.block === i && t.minutes > 0);
  const openCount = ladder.filter((_, i) => !isDone(i)).length;
  // Blocks filled by other time count as tapped once another one is undone, so they stay done.
  const settled = [
    ...room
      .map((minutes, block) => ({ block, minutes }))
      .filter((t) => t.minutes > 0 && isDone(t.block) && !tapped(t.block)),
    ...taps.filter((t) => t.minutes > 0 || !isDone(t.block)),
  ];

  return ladder.map((minutes, i) => {
    if (room[i] === 0) {
      return { minutes, done: true, filled: minutes, locked: true, tapMinutes: 0, tapsAfter: taps, finishes: false, canTap: false };
    }
    if (!isDone(i)) {
      const need = room[i] - filled[i];
      return {
        minutes,
        done: false,
        filled: earlier[i] + filled[i],
        locked: false,
        tapMinutes: need,
        tapsAfter: [...taps.filter((t) => t.block !== i), { block: i, minutes: need }],
        finishes: openCount === 1,
        canTap: true,
      };
    }
    const back = tapped(i)?.minutes ?? room[i];
    const rest = settled.filter((t) => t.block !== i);
    // Other time would move into the block just undone: hold it open, so that time stays where it was.
    const after = fillBlocks(room, rest, actual - back).filled;
    const hold = after[i] === room[i] || (back === room[i] && after.some((m, j) => j !== i && m !== filled[j]));
    return {
      minutes,
      done: true,
      filled: minutes,
      locked: false,
      tapMinutes: back,
      tapsAfter: hold ? [...rest, { block: i, minutes: 0 }] : rest,
      finishes: false,
      canTap: over < back,
    };
  });
}

/**
 * What a carried task's blocks bring to the next day, next to `carriedEstimate`.
 * Nothing once every block is full: the estimate starts over, so the blocks do too.
 */
export function carriedBlocks(task: BlockTask): EarlierBlock[] {
  const blocks = blockStates(task);
  if (blocks.every((b) => b.done)) return [];
  return blocks.flatMap((b, block) => (b.filled > 0 ? [{ block, minutes: b.filled }] : []));
}
