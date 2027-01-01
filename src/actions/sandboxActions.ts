"use server";

import { and, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/drizzle";
import { sandboxes, sandboxLogs, sandboxMilestones } from "@/db/schema/schema";
import { recentPace } from "@/lib/forecast";
import { overLimit } from "@/lib/rate-limit";
import { requireUser } from "@/lib/require-user";
import { assertSandboxOwner, NotFoundError } from "@/lib/ownership";
import { buildProjectInsights, dateKey, INSIGHTS_WINDOW_DAYS, lastNDays } from "@/lib/insights";
import { getUserToday } from "@/lib/user-today";
import {
  parseInput,
  tryParseInput,
  zDateKey,
  zId,
  zLocalDate,
  zOptionalText,
  zText,
} from "@/lib/validation";
import { MAX_ENTRY_MINUTES } from "@/types/skillDashboardTypes";
import { ITEM_ICON_KEYS } from "@/lib/item-icons";
import {
  MILESTONE_STEP_HOURS,
  type NewSandboxLog,
  type SandboxLog,
  type SandboxOverview,
  type SandboxShelfItem,
  type SandboxSummary,
} from "@/types/sandbox";

type Result<T = object> = ({ success: true } & T) | { success: false; error: string };

const fail = (error: string) => ({ success: false as const, error });

/** Owner check that turns "not yours / doesn't exist" into a result instead of a throw. */
async function ownsSandbox(sandboxId: string, userId: string) {
  try {
    await assertSandboxOwner(sandboxId, userId);
    return true;
  } catch (e) {
    if (e instanceof NotFoundError) return false;
    throw e;
  }
}

const day = sql<string>`to_char(${sandboxLogs.loggedDate}, 'YYYY-MM-DD')`;
const minutesSum = sql<number>`coalesce(sum(${sandboxLogs.minutes}), 0)`.mapWith(Number);
const lastDay = sql<string | null>`to_char(max(${sandboxLogs.loggedDate}), 'YYYY-MM-DD')`;
const startOf = (key: string) => new Date(`${key}T00:00:00.000Z`);

/* -------------------------------------------------------------------------- */
/* Sandboxes                                                                  */
/* -------------------------------------------------------------------------- */

const zIcon = z.enum(ITEM_ICON_KEYS);

const sandboxInput = z.object({
  name: zText(120),
  targetHours: z.number().int().min(1).max(100_000),
  icon: zIcon.optional(),
});

/** Every sandbox of the user with its total time and last day. */
export async function getSandboxes(): Promise<{ today: string; sandboxes: SandboxSummary[] }> {
  const userId = await requireUser();
  const today = dateKey(await getUserToday());
  const rows = await db
    .select({
      id: sandboxes.id,
      name: sandboxes.name,
      targetHours: sandboxes.targetHours,
      icon: sandboxes.icon,
      createdAt: sandboxes.createdAt,
      totalMinutes: minutesSum,
      lastLogged: lastDay,
    })
    .from(sandboxes)
    .leftJoin(sandboxLogs, eq(sandboxLogs.sandboxId, sandboxes.id))
    .where(eq(sandboxes.userId, userId))
    .groupBy(sandboxes.id)
    .orderBy(desc(sandboxes.createdAt));
  return { today, sandboxes: rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })) };
}

/** Sessions listed on an open sandbox of the shelf. */
const SHELF_SESSIONS = 4;
/** Enough days for `recentPace`: 4 weeks, and the longest gap a run can have before them. */
const PACE_WINDOW_DAYS = 40;

/** What the list page shows besides the totals: each sandbox's last sessions, named milestones and pace. */
export async function getSandboxShelf(): Promise<Record<string, SandboxShelfItem>> {
  const userId = await requireUser();
  const mine = eq(sandboxes.userId, userId);
  const keys = lastNDays(PACE_WINDOW_DAYS, await getUserToday());
  const ranked = db
    .select({
      sandboxId: sandboxLogs.sandboxId,
      title: sandboxLogs.title,
      minutes: sandboxLogs.minutes,
      date: day.as("date"),
      rank: sql<number>`row_number() over (partition by ${sandboxLogs.sandboxId} order by ${sandboxLogs.loggedDate} desc, ${sandboxLogs.createdAt} desc)`
        .mapWith(Number)
        .as("rank"),
    })
    .from(sandboxLogs)
    .innerJoin(sandboxes, eq(sandboxLogs.sandboxId, sandboxes.id))
    .where(mine)
    .as("ranked");

  const [ids, recent, daily, milestones] = await Promise.all([
    db.select({ id: sandboxes.id }).from(sandboxes).where(mine),
    db.select().from(ranked).where(lte(ranked.rank, SHELF_SESSIONS)).orderBy(ranked.rank),
    db
      .select({ sandboxId: sandboxLogs.sandboxId, day, minutes: minutesSum })
      .from(sandboxLogs)
      .innerJoin(sandboxes, eq(sandboxLogs.sandboxId, sandboxes.id))
      .where(and(mine, gte(sandboxLogs.loggedDate, startOf(keys[0]))))
      .groupBy(sandboxLogs.sandboxId, day),
    db
      .select({
        sandboxId: sandboxMilestones.sandboxId,
        hourMark: sandboxMilestones.hourMark,
        label: sandboxMilestones.label,
      })
      .from(sandboxMilestones)
      .innerJoin(sandboxes, eq(sandboxMilestones.sandboxId, sandboxes.id))
      .where(mine)
      .orderBy(sandboxMilestones.hourMark),
  ]);

  return Object.fromEntries(
    ids.map(({ id }) => [
      id,
      {
        recent: recent.filter((l) => l.sandboxId === id).map(({ title, minutes, date }) => ({ title, minutes, date })),
        milestones: milestones.filter((m) => m.sandboxId === id).map(({ hourMark, label }) => ({ hourMark, label })),
        weeklyMinutes: recentPace(new Map(daily.filter((d) => d.sandboxId === id).map((d) => [d.day, d.minutes])), keys.at(-1)!).weeklyMinutes,
      },
    ])
  );
}

export async function createSandbox(data: {
  name: string;
  targetHours: number;
  icon?: string;
}): Promise<Result<{ sandbox: SandboxSummary }>> {
  const userId = await requireUser();
  const busy = await overLimit(userId, "create");
  if (busy) return busy;
  const input = tryParseInput(sandboxInput, data);
  if (!input) return fail("Give the sandbox a name and a target of at least 1 hour");

  const [row] = await db
    .insert(sandboxes)
    .values({ name: input.name, targetHours: input.targetHours, icon: input.icon ?? null, userId })
    .returning();

  return {
    success: true,
    sandbox: {
      id: row.id,
      name: row.name,
      targetHours: row.targetHours,
      icon: row.icon,
      createdAt: row.createdAt.toISOString(),
      totalMinutes: 0,
      lastLogged: null,
    },
  };
}

export async function deleteSandbox(sandboxId: string): Promise<Result> {
  const userId = await requireUser();
  const busy = await overLimit(userId);
  if (busy) return busy;
  const id = tryParseInput(zId, sandboxId);
  if (!id) return fail("Sandbox not found");

  // Logs and milestones go with it (ON DELETE CASCADE).
  const [deleted] = await db
    .delete(sandboxes)
    .where(and(eq(sandboxes.id, id), eq(sandboxes.userId, userId)))
    .returning({ id: sandboxes.id });
  return deleted ? { success: true } : fail("Sandbox not found");
}

export async function setSandboxIcon(data: { sandboxId: string; icon: string }): Promise<Result> {
  const userId = await requireUser();
  const busy = await overLimit(userId);
  if (busy) return busy;
  const input = tryParseInput(z.object({ sandboxId: zId, icon: zIcon }), data);
  if (!input) return fail("Pick one of the icons");

  const [row] = await db
    .update(sandboxes)
    .set({ icon: input.icon })
    .where(and(eq(sandboxes.id, input.sandboxId), eq(sandboxes.userId, userId)))
    .returning({ id: sandboxes.id });
  return row ? { success: true } : fail("Sandbox not found");
}

/**
 * The detail page header: the sandbox, its trend/streak/pace insights and its
 * named milestones. Null when it doesn't exist or isn't the user's.
 */
export async function getSandboxOverview(sandboxId: string): Promise<SandboxOverview | null> {
  const userId = await requireUser();
  const id = tryParseInput(zId, sandboxId);
  if (!id) return null;

  const [sandbox] = await db
    .select({
      id: sandboxes.id,
      name: sandboxes.name,
      targetHours: sandboxes.targetHours,
      icon: sandboxes.icon,
      createdAt: sandboxes.createdAt,
    })
    .from(sandboxes)
    .where(and(eq(sandboxes.id, id), eq(sandboxes.userId, userId)));
  if (!sandbox) return null;

  const today = await getUserToday();
  const keys = lastNDays(INSIGHTS_WINDOW_DAYS, today);
  const [daily, [totals], milestones] = await Promise.all([
    db
      .select({ day, minutes: minutesSum })
      .from(sandboxLogs)
      .where(and(eq(sandboxLogs.sandboxId, id), gte(sandboxLogs.loggedDate, startOf(keys[0]))))
      .groupBy(day),
    db
      .select({ minutes: minutesSum, last: lastDay })
      .from(sandboxLogs)
      .where(eq(sandboxLogs.sandboxId, id)),
    db
      .select({ hourMark: sandboxMilestones.hourMark, label: sandboxMilestones.label })
      .from(sandboxMilestones)
      .where(eq(sandboxMilestones.sandboxId, id))
      .orderBy(sandboxMilestones.hourMark),
  ]);

  return {
    sandbox: { ...sandbox, createdAt: sandbox.createdAt.toISOString() },
    insights: buildProjectInsights(new Map(daily.map((r) => [r.day, r.minutes])), totals, today),
    milestones,
  };
}

/* -------------------------------------------------------------------------- */
/* Sessions (minutes + local date, like skill time logs)                      */
/* -------------------------------------------------------------------------- */

/** Enough for every session of a sandbox; History groups them by month. */
const LOG_LIMIT = 2000;

const logInput = z.object({
  sandboxId: zId,
  // One entry is capped at 3h (owner decision); longer sessions are split.
  minutes: z
    .number()
    .int()
    .min(1)
    .max(MAX_ENTRY_MINUTES, `Max ${MAX_ENTRY_MINUTES / 60}h per entry`),
  date: zLocalDate,
  title: zOptionalText(200),
});

const toLog = (r: {
  id: string;
  title: string | null;
  minutes: number;
  loggedDate: Date;
  createdAt: Date;
}): SandboxLog => ({
  id: r.id,
  title: r.title,
  minutes: r.minutes,
  date: r.loggedDate.toISOString().slice(0, 10),
  createdAt: r.createdAt.toISOString(),
});

/** The most recent sessions, newest first. */
export async function getSandboxLogs(sandboxId: string): Promise<SandboxLog[]> {
  const userId = await requireUser();
  const id = parseInput(zId, sandboxId);
  await assertSandboxOwner(id, userId);

  const rows = await db
    .select()
    .from(sandboxLogs)
    .where(eq(sandboxLogs.sandboxId, id))
    .orderBy(desc(sandboxLogs.loggedDate), desc(sandboxLogs.createdAt))
    .limit(LOG_LIMIT);
  return rows.map(toLog);
}

/** Log a session that ended now, on the user's local date. */
export async function logSandboxSession(data: NewSandboxLog): Promise<Result<{ log: SandboxLog }>> {
  const userId = await requireUser();
  const busy = await overLimit(userId);
  if (busy) return busy;
  const parsed = logInput.safeParse(data);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid session");
  const input = parsed.data;
  if (!(await ownsSandbox(input.sandboxId, userId))) return fail("Sandbox not found");

  const [row] = await db
    .insert(sandboxLogs)
    .values({
      sandboxId: input.sandboxId,
      title: input.title,
      minutes: input.minutes,
      loggedDate: startOf(input.date),
    })
    .returning();
  return { success: true, log: toLog(row) };
}

const restoreInput = logInput.extend({ date: zDateKey, createdAt: z.iso.datetime() });

/** Put a deleted session back as it was, on any past day (Undo after deleting). */
export async function restoreSandboxLog(
  data: NewSandboxLog & { createdAt: string }
): Promise<Result<{ log: SandboxLog }>> {
  const userId = await requireUser();
  const busy = await overLimit(userId);
  if (busy) return busy;
  const input = tryParseInput(restoreInput, data);
  if (!input) return fail("Invalid session");
  if (!(await ownsSandbox(input.sandboxId, userId))) return fail("Sandbox not found");

  const [row] = await db
    .insert(sandboxLogs)
    .values({
      sandboxId: input.sandboxId,
      title: input.title,
      minutes: input.minutes,
      loggedDate: startOf(input.date),
      createdAt: new Date(input.createdAt),
    })
    .returning();
  return { success: true, log: toLog(row) };
}

/** Remove a session (the Undo toast and the delete button in the session list). */
export async function deleteSandboxLog(logId: string): Promise<Result> {
  const userId = await requireUser();
  const busy = await overLimit(userId);
  if (busy) return busy;
  const id = tryParseInput(zId, logId);
  if (!id) return fail("Session not found");

  const owned = db.select({ id: sandboxes.id }).from(sandboxes).where(eq(sandboxes.userId, userId));
  const [deleted] = await db
    .delete(sandboxLogs)
    .where(and(eq(sandboxLogs.id, id), inArray(sandboxLogs.sandboxId, owned)))
    .returning({ id: sandboxLogs.id });
  return deleted ? { success: true } : fail("Session not found");
}

/* -------------------------------------------------------------------------- */
/* Milestones (only named markers are stored)                                 */
/* -------------------------------------------------------------------------- */

const milestoneInput = z.object({
  sandboxId: zId,
  hourMark: z.number().int().min(MILESTONE_STEP_HOURS).max(100_000).multipleOf(MILESTONE_STEP_HOURS),
  label: zOptionalText(80),
});

/** Name a dial marker. An empty label removes the name (the marker itself stays). */
export async function setMilestoneLabel(data: {
  sandboxId: string;
  hourMark: number;
  label: string | null;
}): Promise<Result> {
  const userId = await requireUser();
  const busy = await overLimit(userId);
  if (busy) return busy;
  const input = tryParseInput(milestoneInput, data);
  if (!input) return fail("Invalid milestone");
  if (!(await ownsSandbox(input.sandboxId, userId))) return fail("Sandbox not found");

  const where = and(
    eq(sandboxMilestones.sandboxId, input.sandboxId),
    eq(sandboxMilestones.hourMark, input.hourMark)
  );
  if (!input.label) {
    await db.delete(sandboxMilestones).where(where);
  } else {
    await db
      .insert(sandboxMilestones)
      .values({ sandboxId: input.sandboxId, hourMark: input.hourMark, label: input.label })
      .onConflictDoUpdate({
        target: [sandboxMilestones.sandboxId, sandboxMilestones.hourMark],
        set: { label: input.label },
      });
  }
  return { success: true };
}
