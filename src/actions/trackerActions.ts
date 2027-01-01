"use server";

import { and, asc, desc, eq, gte, inArray, isNotNull, lt, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/drizzle";
import { trackerBacklog, trackerDays, trackerTaskLogs, trackerTasks, trackerTomorrow } from "@/db/schema/schema";
import { overLimit } from "@/lib/rate-limit";
import { requireUser } from "@/lib/require-user";
import { getOwnedBacklogItem, getOwnedTomorrowItem, getOwnedTrackerTask, NotFoundError } from "@/lib/ownership";
import { BACKLOG_HAS_TIME_MESSAGE, carriedBlocks, carriedEstimate, dayFullMessage, dayLogCap, keptTaps, shiftDate, summarizeDay } from "@/lib/tracker";
import { resolveSkillLink } from "@/lib/skill-tags";
import { defaultWindow } from "@/lib/user-settings";
import { getUserNow, getUserToday } from "@/lib/user-today";
import { parseInput, tryParseInput, zDateKey, zId, zOptionalText, zSkillTag, zText } from "@/lib/validation";
import {
  BLOCK_PRESETS,
  MAX_AVAILABLE_MINUTES,
  MAX_BACKLOG_ITEMS,
  MAX_TASKS_PER_DAY,
  MAX_TOMORROW_ITEMS,
  MAX_TRACKER_TASK_MINUTES,
  MAX_TRACKER_TITLE_LENGTH,
  TRACKER_HISTORY_DAYS,
  type BacklogItem,
  type SkillLink,
  type TomorrowItem,
  type TrackerCarryIn,
  type TrackerDayData,
  type TrackerDaySummary,
  type TrackerTask,
  type TrackerTimeLog,
} from "@/types/tracker";

type Result<T = object> = ({ success: true } & T) | { success: false; error: string };
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const fail = (error: string) => ({ success: false as const, error });
const INVALID = "Invalid input";

/** How far back the "from yesterday" banner looks for the previous tracked day. */
const CARRY_IN_LOOKBACK_DAYS = 14;

const zMinutes = z.number().int().min(1).max(MAX_TRACKER_TASK_MINUTES).nullable();
const zTitle = zText(MAX_TRACKER_TITLE_LENGTH);
const zBlockSize = z
  .number()
  .int()
  .refine((n) => (BLOCK_PRESETS as readonly number[]).includes(n))
  .nullable();
const zBlockTaps = z
  .array(
    z.object({
      block: z.number().int().min(0).max(MAX_TRACKER_TASK_MINUTES),
      // 0 = tapped off and held open.
      minutes: z.number().int().min(0).max(MAX_TRACKER_TASK_MINUTES),
    })
  )
  .max(100);
const zEarlierBlocks = z
  .array(
    z.object({
      block: z.number().int().min(0).max(MAX_TRACKER_TASK_MINUTES),
      minutes: z.number().int().min(1).max(MAX_TRACKER_TASK_MINUTES),
    })
  )
  .max(100);
/** A skill link: always sent together, checked with `resolveSkillLink`. */
const zLink = { skillId: zId.nullable().optional(), skillTag: zSkillTag.nullable().optional() };

const taskCols = {
  id: trackerTasks.id,
  title: trackerTasks.title,
  estimateMinutes: trackerTasks.estimateMinutes,
  actualMinutes: trackerTasks.actualMinutes,
  done: trackerTasks.done,
  carry: trackerTasks.carry,
  carriedFrom: trackerTasks.carriedFrom,
  blockSize: trackerTasks.blockSize,
  blockTaps: trackerTasks.blockTaps,
  earlierBlocks: trackerTasks.earlierBlocks,
  skillId: trackerTasks.skillId,
  skillTag: trackerTasks.skillTag,
};

const tomorrowCols = {
  id: trackerTomorrow.id,
  title: trackerTomorrow.title,
  estimateMinutes: trackerTomorrow.estimateMinutes,
  carriedFrom: trackerTomorrow.carriedFrom,
  sourceTaskId: trackerTomorrow.sourceTaskId,
  skillId: trackerTomorrow.skillId,
  skillTag: trackerTomorrow.skillTag,
};

/** Just the skill link of a row (null when it has none), to copy it onto another. */
const linkOf = (row: SkillLink | undefined): SkillLink => ({
  skillId: row?.skillId ?? null,
  skillTag: row?.skillTag ?? null,
});

/** More time than the day can hold (see `dayLogCap`); the message goes to the toast. */
class DayLimitError extends Error {}

/** A change to the tasks of a day that "Close the day" locked. */
class DayClosedError extends Error {
  constructor() {
    super("This day is closed. Reopen it to change its tasks.");
  }
}

/** Runs a mutation; "not found / not yours", "day is full" and "day is closed" become a result instead of a throw. */
async function guard<T extends object>(fn: () => Promise<Result<T>>): Promise<Result<T>> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof NotFoundError || e instanceof DayLimitError || e instanceof DayClosedError) return fail(e.message);
    throw e;
  }
}

/** Throws DayClosedError when the day was closed (its tasks are read-only until reopened). */
async function assertDayOpen(tx: Tx | typeof db, dayId: string) {
  const [row] = await tx.select({ closedAt: trackerDays.closedAt }).from(trackerDays).where(eq(trackerDays.id, dayId));
  if (row?.closedAt) throw new DayClosedError();
}

/** Slack for the browser's clock running a little ahead of the server's. */
const CLOCK_GRACE_MINUTES = 2;

/** Row lock on the day, so two entries at once can't both slip past the cap. Take it before reading a task's time. */
async function lockDay(tx: Tx, dayId: string) {
  await tx.select({ id: trackerDays.id }).from(trackerDays).where(eq(trackerDays.id, dayId)).for("update");
}

/** Throws DayLimitError unless `add` more minutes fit in the day's logged time. */
async function assertDayRoom(tx: Tx, dayId: string, date: string, add: number) {
  if (add <= 0) return;
  await lockDay(tx, dayId);
  const [row] = await tx
    .select({ total: sql<number>`coalesce(sum(${trackerTasks.actualMinutes}), 0)::int` })
    .from(trackerTasks)
    .where(eq(trackerTasks.dayId, dayId));
  const now = await getUserNow();
  const cap = dayLogCap(date, now.date, now.minute + CLOCK_GRACE_MINUTES);
  const room = Math.max(0, cap - (row?.total ?? 0));
  if (add > room) throw new DayLimitError(dayFullMessage(room, date === now.date));
}

async function todayKey() {
  return (await getUserToday()).toISOString().slice(0, 10);
}

async function findDay(userId: string, date: string) {
  const [row] = await db
    .select()
    .from(trackerDays)
    .where(and(eq(trackerDays.userId, userId), eq(trackerDays.date, date)))
    .limit(1);
  return row;
}

/** The most recent reminder before `date` (new days start with it). */
async function latestReminder(userId: string, date: string) {
  const [row] = await db
    .select({ reminder: trackerDays.reminder })
    .from(trackerDays)
    .where(
      and(eq(trackerDays.userId, userId), lt(trackerDays.date, date), sql`${trackerDays.reminder} is not null`)
    )
    .orderBy(desc(trackerDays.date))
    .limit(1);
  return row?.reminder ?? null;
}

/** The day's id, creating the row (with the last reminder and the usual hours) on first write. */
async function ensureDay(userId: string, date: string): Promise<string> {
  const existing = await findDay(userId, date);
  if (existing) return existing.id;
  const [reminder, window] = await Promise.all([
    latestReminder(userId, date),
    todayKey().then((today) => defaultWindow(userId, date, today)),
  ]);
  const [row] = await db
    .insert(trackerDays)
    .values({ userId, date, reminder, ...window })
    .onConflictDoNothing({ target: [trackerDays.userId, trackerDays.date] })
    .returning({ id: trackerDays.id });
  if (row) return row.id;
  // Lost a race with a parallel first write.
  const again = await findDay(userId, date);
  if (!again) throw new Error("Could not create the day");
  return again.id;
}

/** Writes positions 0..n-1 in the given order (one statement). */
async function writeOrder(tx: Tx | typeof db, dayId: string, ids: string[]) {
  if (ids.length === 0) return;
  const cases = sql.join(
    ids.map((id, i) => sql`when ${id}::uuid then ${i}::int`),
    sql` `
  );
  await tx
    .update(trackerTasks)
    .set({ position: sql`case ${trackerTasks.id} ${cases} end` })
    .where(and(eq(trackerTasks.dayId, dayId), inArray(trackerTasks.id, ids)));
}

/** Attaches each task's time logs (one query), oldest first. */
async function withLogs<T extends { id: string }>(tasks: T[]): Promise<Array<T & { logs: TrackerTimeLog[] }>> {
  if (tasks.length === 0) return [];
  const rows = await db
    .select({
      taskId: trackerTaskLogs.taskId,
      minutes: trackerTaskLogs.minutes,
      loggedAt: trackerTaskLogs.loggedAt,
      fromDone: trackerTaskLogs.fromDone,
    })
    .from(trackerTaskLogs)
    .where(inArray(trackerTaskLogs.taskId, tasks.map((t) => t.id)))
    .orderBy(asc(trackerTaskLogs.loggedAt));
  const byTask = new Map<string, TrackerTimeLog[]>();
  for (const r of rows) {
    const list = byTask.get(r.taskId) ?? [];
    list.push({ minutes: r.minutes, loggedAt: r.loggedAt.toISOString(), fromDone: r.fromDone });
    byTask.set(r.taskId, list);
  }
  return tasks.map((t) => ({ ...t, logs: byTask.get(t.id) ?? [] }));
}

/**
 * The actual time moved from `before` to `after`: an increase is logged now,
 * a decrease trims the newest logs first (same rule as adjustLogs on the client).
 * `undoTap`: a block chip was tapped off, so the newest log of exactly that length goes instead, if there is one.
 */
async function writeActualChange(tx: Tx, taskId: string, before: number, after: number, undoTap: boolean) {
  const delta = after - before;
  if (delta > 0) {
    await tx.insert(trackerTaskLogs).values({ taskId, minutes: delta });
    return;
  }
  let cut = -delta;
  if (cut === 0) return;
  const logs = await tx
    .select({ id: trackerTaskLogs.id, minutes: trackerTaskLogs.minutes })
    .from(trackerTaskLogs)
    .where(eq(trackerTaskLogs.taskId, taskId))
    .orderBy(desc(trackerTaskLogs.loggedAt));
  const exact = undoTap ? logs.find((l) => l.minutes === cut) : undefined;
  if (exact) {
    await tx.delete(trackerTaskLogs).where(eq(trackerTaskLogs.id, exact.id));
    return;
  }
  const drop: string[] = [];
  for (const log of logs) {
    if (cut <= 0) break;
    if (log.minutes <= cut) {
      drop.push(log.id);
      cut -= log.minutes;
    } else {
      await tx.update(trackerTaskLogs).set({ minutes: log.minutes - cut }).where(eq(trackerTaskLogs.id, log.id));
      cut = 0;
    }
  }
  if (drop.length > 0) await tx.delete(trackerTaskLogs).where(inArray(trackerTaskLogs.id, drop));
}

/** What the previous tracked day left for `date`: unfinished tasks marked "carry" + its Tomorrow list. */
async function computeCarryIn(userId: string, date: string): Promise<TrackerCarryIn | null> {
  const [prev] = await db
    .select({ id: trackerDays.id, date: trackerDays.date, closedAt: trackerDays.closedAt })
    .from(trackerDays)
    .where(
      and(
        eq(trackerDays.userId, userId),
        lt(trackerDays.date, date),
        gte(trackerDays.date, shiftDate(date, -CARRY_IN_LOOKBACK_DAYS))
      )
    )
    .orderBy(desc(trackerDays.date))
    .limit(1);
  if (!prev) return null;

  const [carried, planned] = await Promise.all([
    // A closed day already moved its carried tasks into its Tomorrow list.
    prev.closedAt
      ? Promise.resolve([])
      : db
          .select(taskCols)
          .from(trackerTasks)
          .where(and(eq(trackerTasks.dayId, prev.id), eq(trackerTasks.done, false), eq(trackerTasks.carry, true)))
          .orderBy(asc(trackerTasks.position)),
    db.select(tomorrowCols).from(trackerTomorrow).where(eq(trackerTomorrow.dayId, prev.id)).orderBy(asc(trackerTomorrow.position)),
  ]);
  if (carried.length === 0 && planned.length === 0) return null;
  // The logged time stays on its own day: a carried task brings the rest of its estimate and its ticked blocks.
  return {
    fromDate: prev.date,
    carried: carried.map((c) => ({
      ...c,
      estimateMinutes: carriedEstimate(c.estimateMinutes, c.actualMinutes),
      actualMinutes: null,
      blockTaps: [],
      earlierBlocks: carriedBlocks(c),
      logs: [],
    })),
    planned,
  };
}

/* -------------------------------------------------------------------------- */
/* Reads                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * One day with its tasks and Tomorrow list. A day that doesn't exist yet comes
 * back empty (with the last reminder and the usual hours); it's created on the first change.
 * `carryIn` is only offered for the user's today.
 */
export async function getTrackerDay(date: string): Promise<TrackerDayData> {
  const userId = await requireUser();
  const key = parseInput(zDateKey, date);
  const row = await findDay(userId, key);

  const [tasks, tomorrow, reminder]: [TrackerTask[], TomorrowItem[], string | null] = row
    ? await Promise.all([
        db
          .select(taskCols)
          .from(trackerTasks)
          .where(eq(trackerTasks.dayId, row.id))
          .orderBy(asc(trackerTasks.position))
          .then(withLogs),
        db.select(tomorrowCols).from(trackerTomorrow).where(eq(trackerTomorrow.dayId, row.id)).orderBy(asc(trackerTomorrow.position)),
        Promise.resolve(row.reminder),
      ])
    : [[], [], await latestReminder(userId, key)];

  const today = await todayKey();
  const [carryIn, window] = await Promise.all([
    key === today && !row?.carryInHandled ? computeCarryIn(userId, key) : null,
    row ?? defaultWindow(userId, key, today),
  ]);
  const currentTaskId =
    row?.currentTaskId && tasks.some((t) => t.id === row.currentTaskId && !t.done)
      ? row.currentTaskId
      : null;

  return {
    day: {
      date: key,
      availableMinutes: window.availableMinutes,
      availableFrom: window.availableFrom,
      currentTaskId,
      reminder,
      learned: row?.learned ?? null,
      closedAt: row?.closedAt?.toISOString() ?? null,
      tasks,
      tomorrow,
    },
    carryIn,
  };
}

/** Summaries of the last TRACKER_HISTORY_DAYS days (2 queries). */
export async function getTrackerHistory(): Promise<TrackerDaySummary[]> {
  const userId = await requireUser();
  const today = await todayKey();
  const days = await db
    .select()
    .from(trackerDays)
    .where(and(eq(trackerDays.userId, userId), gte(trackerDays.date, shiftDate(today, -(TRACKER_HISTORY_DAYS - 1)))))
    .orderBy(asc(trackerDays.date));
  if (days.length === 0) return [];

  const tasks = await withLogs(
    await db
      .select({ dayId: trackerTasks.dayId, ...taskCols })
      .from(trackerTasks)
      .where(inArray(trackerTasks.dayId, days.map((d) => d.id)))
      .orderBy(asc(trackerTasks.position))
  );

  const byDay = new Map<string, TrackerTask[]>();
  for (const { dayId, ...t } of tasks) {
    const list = byDay.get(dayId) ?? [];
    // Logs come along so History can draw when the time was logged.
    list.push(t);
    byDay.set(dayId, list);
  }
  return days.map((d) =>
    summarizeDay({
      date: d.date,
      availableMinutes: d.availableMinutes,
      availableFrom: d.availableFrom,
      currentTaskId: d.currentTaskId,
      reminder: d.reminder,
      learned: d.learned,
      closedAt: d.closedAt?.toISOString() ?? null,
      tasks: byDay.get(d.id) ?? [],
      tomorrow: [],
    })
  );
}

/* -------------------------------------------------------------------------- */
/* Day                                                                        */
/* -------------------------------------------------------------------------- */

const dayPatchInput = z.object({
  date: zDateKey,
  patch: z
    .object({
      availableMinutes: z.number().int().min(1).max(MAX_AVAILABLE_MINUTES).nullable().optional(),
      availableFrom: z.number().int().min(0).max(1439).nullable().optional(),
      reminder: zOptionalText(400).optional(),
      learned: zOptionalText(1000).optional(),
    })
    .strict(),
});

export async function updateTrackerDay(input: z.input<typeof dayPatchInput>): Promise<Result> {
  const userId = await requireUser();
  const busy = await overLimit(userId);
  if (busy) return busy;
  const data = tryParseInput(dayPatchInput, input);
  if (!data) return fail(INVALID);
  const patch = Object.fromEntries(Object.entries(data.patch).filter(([, v]) => v !== undefined));
  if (Object.keys(patch).length === 0) return { success: true };

  const dayId = await ensureDay(userId, data.date);
  await db.update(trackerDays).set({ ...patch, updatedAt: new Date() }).where(eq(trackerDays.id, dayId));
  return { success: true };
}

/* -------------------------------------------------------------------------- */
/* Tasks                                                                      */
/* -------------------------------------------------------------------------- */

const addTaskInput = z.object({
  date: zDateKey,
  title: zTitle,
  estimateMinutes: zMinutes.optional(),
  actualMinutes: zMinutes.optional(),
  done: z.boolean().optional(),
  carry: z.boolean().optional(),
  carriedFrom: zDateKey.nullable().optional(),
  blockSize: zBlockSize.optional(),
  blockTaps: zBlockTaps.optional(),
  /** Undo of a delete: the blocks a carried task came with. */
  earlierBlocks: zEarlierBlocks.optional(),
  ...zLink,
  /** Insert at this index (Undo of a delete); appended when omitted. */
  index: z.number().int().min(0).max(MAX_TASKS_PER_DAY).optional(),
  /** Undo of a delete: the task's time logs, so the dial keeps their times. */
  logs: z
    .array(
      z.object({
        minutes: z.number().int().min(1).max(MAX_TRACKER_TASK_MINUTES),
        loggedAt: z.iso.datetime({ offset: true }),
        fromDone: z.boolean(),
      })
    )
    .max(200)
    .optional(),
});

export async function addTrackerTask(input: z.input<typeof addTaskInput>): Promise<Result<{ task: TrackerTask }>> {
  const userId = await requireUser();
  const busy = await overLimit(userId);
  if (busy) return busy;
  const data = tryParseInput(addTaskInput, input);
  if (!data) return fail(INVALID);
  const dayId = await ensureDay(userId, data.date);

  return guard(async () => {
    const link = await resolveSkillLink(userId, data.skillId, data.skillTag);
    return db.transaction(async (tx) => {
      await assertDayOpen(tx, dayId);
      // Undo of a delete brings its time back: it must still fit in the day.
      await assertDayRoom(tx, dayId, data.date, data.actualMinutes ?? 0);
      const existing = await tx
        .select({ id: trackerTasks.id })
        .from(trackerTasks)
        .where(eq(trackerTasks.dayId, dayId))
        .orderBy(asc(trackerTasks.position));
      if (existing.length >= MAX_TASKS_PER_DAY) return fail(`A day can hold up to ${MAX_TASKS_PER_DAY} tasks`);

      const index = Math.min(data.index ?? existing.length, existing.length);
      const [task] = await tx
        .insert(trackerTasks)
        .values({
          dayId,
          position: index,
          title: data.title,
          estimateMinutes: data.estimateMinutes ?? null,
          actualMinutes: data.actualMinutes ?? null,
          done: data.done ?? false,
          carry: data.carry ?? true,
          carriedFrom: data.carriedFrom ?? null,
          blockSize: data.blockSize ?? null,
          blockTaps: data.blockTaps ?? [],
          earlierBlocks: data.earlierBlocks ?? [],
          ...link,
        })
        .returning(taskCols);

      const logs = data.logs ?? [];
      if (logs.length > 0) {
        await tx.insert(trackerTaskLogs).values(
          logs.map((l) => ({ taskId: task.id, minutes: l.minutes, loggedAt: new Date(l.loggedAt), fromDone: l.fromDone }))
        );
      }

      if (index < existing.length) {
        const ids = existing.map((r) => r.id);
        ids.splice(index, 0, task.id);
        await writeOrder(tx, dayId, ids);
      }
      return { success: true as const, task: { ...task, logs } };
    });
  });
}

const taskPatchInput = z.object({
  taskId: zId,
  patch: z
    .object({
      title: zTitle.optional(),
      estimateMinutes: zMinutes.optional(),
      actualMinutes: zMinutes.optional(),
      done: z.boolean().optional(),
      carry: z.boolean().optional(),
      blockSize: zBlockSize.optional(),
      blockTaps: zBlockTaps.optional(),
      ...zLink,
    })
    .strict(),
});

const currentInput = z.object({ date: zDateKey, taskId: zId.nullable() });

export async function setCurrentTask(input: z.input<typeof currentInput>): Promise<Result> {
  const userId = await requireUser();
  const busy = await overLimit(userId);
  if (busy) return busy;
  const data = tryParseInput(currentInput, input);
  if (!data) return fail(INVALID);
  const dayId = await ensureDay(userId, data.date);

  return guard(async () => {
    await assertDayOpen(db, dayId);
    if (data.taskId !== null) {
      const [task] = await db
        .select({ id: trackerTasks.id })
        .from(trackerTasks)
        .where(and(eq(trackerTasks.id, data.taskId), eq(trackerTasks.dayId, dayId), eq(trackerTasks.done, false)))
        .limit(1);
      if (!task) return fail(INVALID);
    }

    await db
      .update(trackerDays)
      .set({ currentTaskId: data.taskId, updatedAt: new Date() })
      .where(eq(trackerDays.id, dayId));
    return { success: true };
  });
}

export async function updateTrackerTask(input: z.input<typeof taskPatchInput>): Promise<Result> {
  const userId = await requireUser();
  const busy = await overLimit(userId);
  if (busy) return busy;
  const data = tryParseInput(taskPatchInput, input);
  if (!data) return fail(INVALID);
  return guard(async () => {
    const task = await getOwnedTrackerTask(data.taskId, userId);
    await assertDayOpen(db, task.dayId);
    const patch: Record<string, unknown> = Object.fromEntries(
      Object.entries(data.patch).filter(([, v]) => v !== undefined)
    );
    if (data.patch.skillId !== undefined || data.patch.skillTag !== undefined) {
      Object.assign(patch, await resolveSkillLink(userId, data.patch.skillId, data.patch.skillTag));
    }
    // Another preset is another ladder, for what's left of the estimate.
    if (data.patch.blockSize !== undefined) patch.earlierBlocks = [];
    if (Object.keys(patch).length > 0) {
      await db.transaction(async (tx) => {
        if (data.patch.actualMinutes !== undefined) await lockDay(tx, task.dayId);
        const [row] = await tx
          .select({
            actual: trackerTasks.actualMinutes,
            done: trackerTasks.done,
            estimateMinutes: trackerTasks.estimateMinutes,
            blockSize: trackerTasks.blockSize,
            blockTaps: trackerTasks.blockTaps,
            earlierBlocks: trackerTasks.earlierBlocks,
          })
          .from(trackerTasks)
          .where(eq(trackerTasks.id, task.id));
        const before = row?.actual ?? 0;
        if (data.patch.actualMinutes !== undefined) {
          await assertDayRoom(tx, task.dayId, task.date, (data.patch.actualMinutes ?? 0) - before);
          await writeActualChange(tx, task.id, before, data.patch.actualMinutes ?? 0, data.patch.blockTaps !== undefined);
          // Time lowered by hand: the newest tapped blocks open again.
          if (row && data.patch.blockTaps === undefined && (data.patch.actualMinutes ?? 0) < before) {
            patch.blockTaps = keptTaps({ ...row, actualMinutes: data.patch.actualMinutes });
          }
        } else if (data.patch.done === false && row?.done) {
          // Unticking: take back only the time the done panel added.
          const added = await tx
            .delete(trackerTaskLogs)
            .where(and(eq(trackerTaskLogs.taskId, task.id), eq(trackerTaskLogs.fromDone, true)))
            .returning({ minutes: trackerTaskLogs.minutes });
          const removed = added.reduce((sum, l) => sum + l.minutes, 0);
          if (removed > 0) patch.actualMinutes = before - removed > 0 ? before - removed : null;
        }
        await tx.update(trackerTasks).set(patch).where(eq(trackerTasks.id, task.id));
        if (data.patch.done === true) {
          await tx
            .update(trackerDays)
            .set({ currentTaskId: null })
            .where(and(eq(trackerDays.id, task.dayId), eq(trackerDays.currentTaskId, task.id)));
        }
      });
    }
    return { success: true };
  });
}

const completeInput = z.object({
  taskId: zId,
  /** Time to log now (0 = just mark it done). */
  minutes: z.number().int().min(0).max(MAX_TRACKER_TASK_MINUTES),
});

/** Done panel: log `minutes` now and mark the task done, in one write. */
export async function completeTrackerTask(input: z.input<typeof completeInput>): Promise<Result> {
  const userId = await requireUser();
  const busy = await overLimit(userId);
  if (busy) return busy;
  const data = tryParseInput(completeInput, input);
  if (!data) return fail(INVALID);
  return guard(async () => {
    const task = await getOwnedTrackerTask(data.taskId, userId);
    await db.transaction(async (tx) => {
      await lockDay(tx, task.dayId);
      await assertDayOpen(tx, task.dayId);
      const [row] = await tx
        .select({ actual: trackerTasks.actualMinutes })
        .from(trackerTasks)
        .where(eq(trackerTasks.id, task.id));
      const before = row?.actual ?? 0;
      const minutes = Math.min(data.minutes, MAX_TRACKER_TASK_MINUTES - before);
      await assertDayRoom(tx, task.dayId, task.date, minutes);
      if (minutes > 0) {
        await tx.insert(trackerTaskLogs).values({ taskId: task.id, minutes, fromDone: true });
      }
      await tx
        .update(trackerTasks)
        .set({ done: true, actualMinutes: before + minutes > 0 ? before + minutes : null })
        .where(eq(trackerTasks.id, task.id));
      await tx
        .update(trackerDays)
        .set({ currentTaskId: null })
        .where(and(eq(trackerDays.id, task.dayId), eq(trackerDays.currentTaskId, task.id)));
    });
    return { success: true };
  });
}

export async function deleteTrackerTask(taskId: string): Promise<Result> {
  const userId = await requireUser();
  const busy = await overLimit(userId);
  if (busy) return busy;
  const id = tryParseInput(zId, taskId);
  if (!id) return fail(INVALID);
  return guard(async () => {
    const task = await getOwnedTrackerTask(id, userId);
    await assertDayOpen(db, task.dayId);
    await db.delete(trackerTasks).where(eq(trackerTasks.id, task.id));
    return { success: true };
  });
}

const reorderInput = z.object({
  date: zDateKey,
  orderedIds: z.array(zId).max(MAX_TASKS_PER_DAY),
});

/** Saves the task order. Ids not in the day are ignored; tasks missing from the list keep their relative order at the end. */
export async function reorderTrackerTasks(input: z.input<typeof reorderInput>): Promise<Result> {
  const userId = await requireUser();
  const busy = await overLimit(userId);
  if (busy) return busy;
  const data = tryParseInput(reorderInput, input);
  if (!data) return fail(INVALID);
  const day = await findDay(userId, data.date);
  if (!day) return fail("Day not found");
  if (day.closedAt) return fail(new DayClosedError().message);

  const current = (
    await db
      .select({ id: trackerTasks.id })
      .from(trackerTasks)
      .where(eq(trackerTasks.dayId, day.id))
      .orderBy(asc(trackerTasks.position))
  ).map((r) => r.id);
  const known = new Set(current);
  const ordered = [...new Set(data.orderedIds)].filter((id) => known.has(id));
  const placed = new Set(ordered);
  await writeOrder(db, day.id, [...ordered, ...current.filter((id) => !placed.has(id))]);
  return { success: true };
}

/* -------------------------------------------------------------------------- */
/* Tomorrow list                                                              */
/* -------------------------------------------------------------------------- */

const addTomorrowInput = z.object({
  date: zDateKey,
  title: zTitle,
  estimateMinutes: zMinutes.optional(),
});

export async function addTomorrowItem(
  input: z.input<typeof addTomorrowInput>
): Promise<Result<{ item: TomorrowItem }>> {
  const userId = await requireUser();
  const busy = await overLimit(userId);
  if (busy) return busy;
  const data = tryParseInput(addTomorrowInput, input);
  if (!data) return fail(INVALID);
  const dayId = await ensureDay(userId, data.date);

  const [{ count, maxPos }] = await db
    .select({
      count: sql<number>`count(*)`.mapWith(Number),
      maxPos: sql<number>`coalesce(max(${trackerTomorrow.position}), -1)`.mapWith(Number),
    })
    .from(trackerTomorrow)
    .where(eq(trackerTomorrow.dayId, dayId));
  if (count >= MAX_TOMORROW_ITEMS) return fail(`Up to ${MAX_TOMORROW_ITEMS} items`);

  const [item] = await db
    .insert(trackerTomorrow)
    .values({ dayId, position: maxPos + 1, title: data.title, estimateMinutes: data.estimateMinutes ?? null })
    .returning(tomorrowCols);
  return { success: true, item };
}

const tomorrowPatchInput = z.object({
  id: zId,
  patch: z.object({ title: zTitle.optional(), estimateMinutes: zMinutes.optional() }).strict(),
});

export async function updateTomorrowItem(input: z.input<typeof tomorrowPatchInput>): Promise<Result> {
  const userId = await requireUser();
  const busy = await overLimit(userId);
  if (busy) return busy;
  const data = tryParseInput(tomorrowPatchInput, input);
  if (!data) return fail(INVALID);
  return guard(async () => {
    const item = await getOwnedTomorrowItem(data.id, userId);
    const patch = Object.fromEntries(Object.entries(data.patch).filter(([, v]) => v !== undefined));
    if (Object.keys(patch).length > 0) {
      await db.update(trackerTomorrow).set(patch).where(eq(trackerTomorrow.id, item.id));
    }
    return { success: true };
  });
}

export async function removeTomorrowItem(id: string): Promise<Result> {
  const userId = await requireUser();
  const busy = await overLimit(userId);
  if (busy) return busy;
  const itemId = tryParseInput(zId, id);
  if (!itemId) return fail(INVALID);
  return guard(async () => {
    const item = await getOwnedTomorrowItem(itemId, userId);
    await db.delete(trackerTomorrow).where(eq(trackerTomorrow.id, item.id));
    return { success: true };
  });
}

/* -------------------------------------------------------------------------- */
/* Carry-in ("from yesterday" banner)                                         */
/* -------------------------------------------------------------------------- */

const dateInput = z.object({ date: zDateKey });

/**
 * Adds the previous day's Tomorrow list, then its carried tasks, after the
 * day's own tasks. Titles already on the day (or repeated) are skipped; a
 * planned item that was also carried keeps the carried task's details. Blocks
 * done before come along ticked, whether or not that day was closed.
 */
export async function importCarryIn(input: z.input<typeof dateInput>): Promise<Result<{ added: number }>> {
  const userId = await requireUser();
  const busy = await overLimit(userId);
  if (busy) return busy;
  const data = tryParseInput(dateInput, input);
  if (!data) return fail(INVALID);
  const dayId = await ensureDay(userId, data.date);
  const carryIn = await computeCarryIn(userId, data.date);

  return guard(() => db.transaction(async (tx) => {
    await assertDayOpen(tx, dayId);
    const existing = await tx
      .select({ title: trackerTasks.title, position: trackerTasks.position })
      .from(trackerTasks)
      .where(eq(trackerTasks.dayId, dayId));
    const seen = new Set(existing.map((t) => t.title.toLowerCase()));
    let position = existing.reduce((m, t) => Math.max(m, t.position), -1) + 1;
    const rows: (typeof trackerTasks.$inferInsert)[] = [];
    const room = MAX_TASKS_PER_DAY - existing.length;

    if (carryIn) {
      const carriedByTitle = new Map(carryIn.carried.map((c) => [c.title.toLowerCase(), c]));
      // Items "Close the day" moved: their blocks are read from the task they came from.
      const sourceIds = carryIn.planned.flatMap((p) => p.sourceTaskId ?? []);
      const sources = new Map(
        sourceIds.length === 0
          ? []
          : (await tx.select(taskCols).from(trackerTasks).where(inArray(trackerTasks.id, sourceIds))).map((t) => [
              t.id,
              { blockSize: t.blockSize, earlierBlocks: carriedBlocks(t) },
            ])
      );
      const candidates = [
        ...carryIn.planned.map((p) => {
          const c = carriedByTitle.get(p.title.toLowerCase());
          const blocks = (p.sourceTaskId && sources.get(p.sourceTaskId)) || c;
          return {
            title: p.title,
            estimateMinutes: p.estimateMinutes ?? c?.estimateMinutes ?? null,
            // Moved by "Close the day" (carriedFrom set) or also carried: it keeps its first day.
            carried: !!c || !!p.carriedFrom,
            origin: p.carriedFrom ?? c?.carriedFrom ?? null,
            blockSize: blocks?.blockSize ?? null,
            earlierBlocks: blocks?.earlierBlocks ?? [],
            ...linkOf(p.skillId ? p : c),
          };
        }),
        ...carryIn.carried.map((c) => ({
          title: c.title,
          estimateMinutes: c.estimateMinutes,
          carried: true,
          origin: c.carriedFrom,
          blockSize: c.blockSize,
          earlierBlocks: c.earlierBlocks,
          ...linkOf(c),
        })),
      ];
      for (const c of candidates) {
        const k = c.title.toLowerCase();
        if (seen.has(k) || rows.length >= room) continue;
        seen.add(k);
        rows.push({
          dayId,
          position: position++,
          title: c.title,
          estimateMinutes: c.estimateMinutes,
          // Keep the first day across repeated carry-overs so "added N days ago" stays honest.
          carriedFrom: c.carried ? (c.origin ?? carryIn.fromDate) : null,
          blockSize: c.blockSize,
          earlierBlocks: c.earlierBlocks,
          ...linkOf(c),
        });
      }
      if (rows.length > 0) await tx.insert(trackerTasks).values(rows);
    }

    await tx.update(trackerDays).set({ carryInHandled: true, updatedAt: new Date() }).where(eq(trackerDays.id, dayId));
    return { success: true as const, added: rows.length };
  }));
}

export async function dismissCarryIn(input: z.input<typeof dateInput>): Promise<Result> {
  const userId = await requireUser();
  const busy = await overLimit(userId);
  if (busy) return busy;
  const data = tryParseInput(dateInput, input);
  if (!data) return fail(INVALID);
  const dayId = await ensureDay(userId, data.date);
  await db.update(trackerDays).set({ carryInHandled: true, updatedAt: new Date() }).where(eq(trackerDays.id, dayId));
  return { success: true };
}

/* -------------------------------------------------------------------------- */
/* Close the day                                                              */
/* -------------------------------------------------------------------------- */

/**
 * "Close the day": the unfinished tasks ticked to carry over go to the end of
 * this day's Tomorrow list (titles already there are skipped), keeping the day
 * they were first planned. The tasks stay on this day with their time, and the
 * day's tasks are read-only until reopened. Closing twice changes nothing.
 */
export async function closeTrackerDay(input: z.input<typeof dateInput>): Promise<Result<{ moved: number }>> {
  const userId = await requireUser();
  const busy = await overLimit(userId);
  if (busy) return busy;
  const data = tryParseInput(dateInput, input);
  if (!data) return fail(INVALID);
  const dayId = await ensureDay(userId, data.date);

  return db.transaction(async (tx) => {
    await lockDay(tx, dayId);
    const [day] = await tx.select({ closedAt: trackerDays.closedAt }).from(trackerDays).where(eq(trackerDays.id, dayId));
    if (day?.closedAt) return { success: true as const, moved: 0 };

    const [carried, list] = await Promise.all([
      tx
        .select({
          id: trackerTasks.id,
          title: trackerTasks.title,
          estimateMinutes: trackerTasks.estimateMinutes,
          actualMinutes: trackerTasks.actualMinutes,
          carriedFrom: trackerTasks.carriedFrom,
          skillId: trackerTasks.skillId,
          skillTag: trackerTasks.skillTag,
        })
        .from(trackerTasks)
        .where(and(eq(trackerTasks.dayId, dayId), eq(trackerTasks.done, false), eq(trackerTasks.carry, true)))
        .orderBy(asc(trackerTasks.position)),
      tx
        .select({ title: trackerTomorrow.title, position: trackerTomorrow.position })
        .from(trackerTomorrow)
        .where(eq(trackerTomorrow.dayId, dayId)),
    ]);

    const seen = new Set(list.map((t) => t.title.toLowerCase()));
    let position = list.reduce((m, t) => Math.max(m, t.position), -1) + 1;
    const room = MAX_TOMORROW_ITEMS - list.length;
    const rows: (typeof trackerTomorrow.$inferInsert)[] = [];
    for (const t of carried) {
      const k = t.title.toLowerCase();
      if (seen.has(k)) continue;
      if (rows.length >= room) return fail(`Tomorrow's list holds up to ${MAX_TOMORROW_ITEMS} items. Remove a few first.`);
      seen.add(k);
      rows.push({
        dayId,
        position: position++,
        title: t.title,
        estimateMinutes: carriedEstimate(t.estimateMinutes, t.actualMinutes),
        carriedFrom: t.carriedFrom ?? data.date,
        sourceTaskId: t.id,
        ...linkOf(t),
      });
    }
    if (rows.length > 0) await tx.insert(trackerTomorrow).values(rows);

    const now = new Date();
    await tx.update(trackerDays).set({ closedAt: now, currentTaskId: null, updatedAt: now }).where(eq(trackerDays.id, dayId));
    return { success: true as const, moved: rows.length };
  });
}

/** "Reopen day": the items Close the day moved leave the Tomorrow list and the tasks can be edited again. */
export async function reopenTrackerDay(input: z.input<typeof dateInput>): Promise<Result> {
  const userId = await requireUser();
  const busy = await overLimit(userId);
  if (busy) return busy;
  const data = tryParseInput(dateInput, input);
  if (!data) return fail(INVALID);
  const day = await findDay(userId, data.date);
  if (!day) return fail("Day not found");

  await db.transaction(async (tx) => {
    await lockDay(tx, day.id);
    await tx
      .delete(trackerTomorrow)
      .where(and(eq(trackerTomorrow.dayId, day.id), isNotNull(trackerTomorrow.sourceTaskId)));
    await tx.update(trackerDays).set({ closedAt: null, updatedAt: new Date() }).where(eq(trackerDays.id, day.id));
  });
  return { success: true };
}

/* -------------------------------------------------------------------------- */
/* Backlog                                                                    */
/* -------------------------------------------------------------------------- */

const backlogCols = {
  id: trackerBacklog.id,
  title: trackerBacklog.title,
  estimateMinutes: trackerBacklog.estimateMinutes,
  addedOn: trackerBacklog.addedOn,
  skillId: trackerBacklog.skillId,
  skillTag: trackerBacklog.skillTag,
};

/** The user's backlog, newest first. */
export async function getTrackerBacklog(): Promise<BacklogItem[]> {
  const userId = await requireUser();
  return db
    .select(backlogCols)
    .from(trackerBacklog)
    .where(eq(trackerBacklog.userId, userId))
    .orderBy(desc(trackerBacklog.createdAt))
    .limit(MAX_BACKLOG_ITEMS);
}

async function backlogCount(userId: string) {
  const [row] = await db
    .select({ n: sql<number>`count(*)`.mapWith(Number) })
    .from(trackerBacklog)
    .where(eq(trackerBacklog.userId, userId));
  return row?.n ?? 0;
}

const BACKLOG_FULL = `The backlog holds up to ${MAX_BACKLOG_ITEMS} tasks`;

const addBacklogInput = z.object({
  title: zTitle,
  estimateMinutes: zMinutes.optional(),
  /** Undo of a remove: keeps the item's age. Defaults to today. */
  addedOn: zDateKey.optional(),
  ...zLink,
});

export async function addBacklogItem(input: z.input<typeof addBacklogInput>): Promise<Result<{ item: BacklogItem }>> {
  const userId = await requireUser();
  const busy = await overLimit(userId);
  if (busy) return busy;
  const data = tryParseInput(addBacklogInput, input);
  if (!data) return fail(INVALID);
  if ((await backlogCount(userId)) >= MAX_BACKLOG_ITEMS) return fail(BACKLOG_FULL);
  const today = await todayKey();
  return guard(async () => {
    const link = await resolveSkillLink(userId, data.skillId, data.skillTag);
    const [item] = await db
      .insert(trackerBacklog)
      .values({
        userId,
        title: data.title,
        estimateMinutes: data.estimateMinutes ?? null,
        addedOn: data.addedOn && data.addedOn < today ? data.addedOn : today,
        ...link,
      })
      .returning(backlogCols);
    return { success: true, item };
  });
}

const backlogPatchInput = z.object({
  id: zId,
  patch: z.object({ title: zTitle.optional(), estimateMinutes: zMinutes.optional(), ...zLink }).strict(),
});

export async function updateBacklogItem(input: z.input<typeof backlogPatchInput>): Promise<Result> {
  const userId = await requireUser();
  const busy = await overLimit(userId);
  if (busy) return busy;
  const data = tryParseInput(backlogPatchInput, input);
  if (!data) return fail(INVALID);
  return guard(async () => {
    const item = await getOwnedBacklogItem(data.id, userId);
    const patch: Record<string, unknown> = Object.fromEntries(
      Object.entries(data.patch).filter(([, v]) => v !== undefined)
    );
    if (data.patch.skillId !== undefined || data.patch.skillTag !== undefined) {
      Object.assign(patch, await resolveSkillLink(userId, data.patch.skillId, data.patch.skillTag));
    }
    if (Object.keys(patch).length > 0) await db.update(trackerBacklog).set(patch).where(eq(trackerBacklog.id, item.id));
    return { success: true };
  });
}

export async function removeBacklogItem(id: string): Promise<Result> {
  const userId = await requireUser();
  const busy = await overLimit(userId);
  if (busy) return busy;
  const itemId = tryParseInput(zId, id);
  if (!itemId) return fail(INVALID);
  return guard(async () => {
    const item = await getOwnedBacklogItem(itemId, userId);
    await db.delete(trackerBacklog).where(eq(trackerBacklog.id, item.id));
    return { success: true };
  });
}

const pullInput = z.object({
  ids: z.array(zId).min(1).max(MAX_BACKLOG_ITEMS),
  date: zDateKey,
  to: z.enum(["day", "tomorrow"]),
});

/**
 * Moves backlog items into `date` (as tasks at the end of the list) or into its
 * Tomorrow list, then off the backlog. Items keep their age: one planned before
 * `date` shows the "Nd ago" chip. Ids that aren't the user's are ignored.
 */
export async function pullBacklogItems(input: z.input<typeof pullInput>): Promise<Result<{ added: number }>> {
  const userId = await requireUser();
  const busy = await overLimit(userId);
  if (busy) return busy;
  const data = tryParseInput(pullInput, input);
  if (!data) return fail(INVALID);
  const items = await db
    .select(backlogCols)
    .from(trackerBacklog)
    .where(and(eq(trackerBacklog.userId, userId), inArray(trackerBacklog.id, data.ids)))
    .orderBy(desc(trackerBacklog.createdAt));
  if (items.length === 0) return { success: true, added: 0 };
  const dayId = await ensureDay(userId, data.date);
  const age = (i: BacklogItem) => (i.addedOn < data.date ? i.addedOn : null);

  return guard(() =>
    db.transaction(async (tx) => {
      await lockDay(tx, dayId);
      if (data.to === "day") {
        await assertDayOpen(tx, dayId);
        const [{ count, maxPos }] = await tx
          .select({
            count: sql<number>`count(*)`.mapWith(Number),
            maxPos: sql<number>`coalesce(max(${trackerTasks.position}), -1)`.mapWith(Number),
          })
          .from(trackerTasks)
          .where(eq(trackerTasks.dayId, dayId));
        if (count + items.length > MAX_TASKS_PER_DAY) return fail(`A day can hold up to ${MAX_TASKS_PER_DAY} tasks`);
        await tx.insert(trackerTasks).values(
          items.map((i, n) => ({
            dayId,
            position: maxPos + 1 + n,
            title: i.title,
            estimateMinutes: i.estimateMinutes,
            carriedFrom: age(i),
            ...linkOf(i),
          }))
        );
      } else {
        const [{ count, maxPos }] = await tx
          .select({
            count: sql<number>`count(*)`.mapWith(Number),
            maxPos: sql<number>`coalesce(max(${trackerTomorrow.position}), -1)`.mapWith(Number),
          })
          .from(trackerTomorrow)
          .where(eq(trackerTomorrow.dayId, dayId));
        if (count + items.length > MAX_TOMORROW_ITEMS) return fail(`Up to ${MAX_TOMORROW_ITEMS} items`);
        await tx.insert(trackerTomorrow).values(
          items.map((i, n) => ({
            dayId,
            position: maxPos + 1 + n,
            title: i.title,
            estimateMinutes: i.estimateMinutes,
            carriedFrom: age(i),
            ...linkOf(i),
          }))
        );
      }
      await tx.delete(trackerBacklog).where(inArray(trackerBacklog.id, items.map((i) => i.id)));
      return { success: true as const, added: items.length };
    })
  );
}

/**
 * An open task leaves its day for the backlog, keeping the day it was first
 * planned. Tasks with logged time stay (moving would drop that time from the day).
 */
export async function moveTaskToBacklog(taskId: string): Promise<Result<{ item: BacklogItem }>> {
  const userId = await requireUser();
  const busy = await overLimit(userId);
  if (busy) return busy;
  const id = tryParseInput(zId, taskId);
  if (!id) return fail(INVALID);
  return guard(async () => {
    const owned = await getOwnedTrackerTask(id, userId);
    if ((await backlogCount(userId)) >= MAX_BACKLOG_ITEMS) return fail(BACKLOG_FULL);
    return db.transaction(async (tx) => {
      await lockDay(tx, owned.dayId);
      await assertDayOpen(tx, owned.dayId);
      const [task] = await tx
        .select({
          title: trackerTasks.title,
          estimateMinutes: trackerTasks.estimateMinutes,
          actualMinutes: trackerTasks.actualMinutes,
          done: trackerTasks.done,
          carriedFrom: trackerTasks.carriedFrom,
          skillId: trackerTasks.skillId,
          skillTag: trackerTasks.skillTag,
        })
        .from(trackerTasks)
        .where(eq(trackerTasks.id, owned.id));
      if (!task || task.done) return fail("Only open tasks can move to the backlog");
      if ((task.actualMinutes ?? 0) > 0) return fail(BACKLOG_HAS_TIME_MESSAGE);
      const [item] = await tx
        .insert(trackerBacklog)
        .values({
          userId,
          title: task.title,
          estimateMinutes: task.estimateMinutes,
          addedOn: task.carriedFrom ?? owned.date,
          ...linkOf(task),
        })
        .returning(backlogCols);
      // current_task_id clears itself (ON DELETE SET NULL).
      await tx.delete(trackerTasks).where(eq(trackerTasks.id, owned.id));
      return { success: true as const, item };
    });
  });
}
