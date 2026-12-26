import { eq, sql } from "drizzle-orm";
import { afterEach, beforeEach, expect, vi } from "vitest";
import { getTrackerDay } from "@/actions/trackerActions";
import { user } from "@/db/schema/auth-schema";
import { rateLimits } from "@/db/schema/schema";
import { shiftDate } from "@/lib/tracker";
import { db } from "./db";
import { session, signIn } from "./session";

/** Wednesday 16 December 2026, 15:00 in UTC: the server's and (unless a test sets a zone) the user's clock. */
export const NOW = new Date("2026-12-16T15:00:00Z");
export const TODAY = "2026-12-16";
export const YESTERDAY = shiftDate(TODAY, -1);
export const TOMORROW = shiftDate(TODAY, 1);

export const ALICE = "alice";
export const BOB = "bob";

/** Lets a second pass. The database reads the same clock, so entries get their own times. */
export const tick = () => vi.setSystemTime(Date.now() + 1000);

/** Before each test: the clock at NOW (it moves only with `tick`), empty tables, two users, Alice signed in. */
export function freshWorld() {
  beforeEach(async () => {
    // Only Date: the database driver needs real timers.
    vi.useFakeTimers({ toFake: ["Date"], now: NOW });
    session.timeZone = null;
    await db.delete(user);
    await db.delete(rateLimits);
    await db.insert(user).values([ALICE, BOB].map((id) => ({ id, name: id, email: `${id}@example.com` })));
    signIn(ALICE);
  });
  afterEach(() => {
    vi.useRealTimers();
  });
}

/** The result of an action that must work; a second passes after it. */
export async function ok<T extends { success: boolean }>(result: Promise<T>): Promise<Extract<T, { success: true }>> {
  const r = await result;
  expect(r).toMatchObject({ success: true });
  tick();
  return r as Extract<T, { success: true }>;
}

/** The error message of an action that must be refused. */
export async function refused(result: Promise<{ success: boolean; error?: string }>): Promise<string> {
  const r = await result;
  expect(r.success).toBe(false);
  return r.error ?? "";
}

export const dayOf = async (date = TODAY) => (await getTrackerDay(date)).day;

export async function taskNamed(title: string, date = TODAY) {
  const task = (await dayOf(date)).tasks.find((t) => t.title === title);
  if (!task) throw new Error(`No task "${title}" on ${date}`);
  return task;
}

export { db, eq, sql };
