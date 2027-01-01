import { describe, expect, it } from "vitest";
import { hourLines, minutesByWeek, monthsGrid, recentDays, skillTicks, weekDays, weekSoFar } from "@/lib/overview";
import { summarizeDay } from "@/lib/tracker";
import type { TrackerDaySummary, TrackerTask } from "@/types/tracker";

/** A Wednesday. */
const TODAY = "2026-12-16";
/** Local time, as the browser reads it. */
const at = (date: string, hour: number) => new Date(`${date}T${String(hour).padStart(2, "0")}:00:00`).toISOString();

const day = (date: string, logs: [minutes: number, loggedAt?: string][], more: Partial<TrackerTask> = {}, availableMinutes: number | null = null) =>
  summarizeDay({
    date, availableMinutes, availableFrom: null, currentTaskId: null, reminder: null, learned: null, closedAt: null, tomorrow: [],
    tasks: logs.map(([actualMinutes, loggedAt], i) => ({
      id: `${date}-${i}`, title: "t", estimateMinutes: null, actualMinutes, done: false, carry: true, carriedFrom: null, blockSize: null,
      blockTaps: [], earlierBlocks: [], skillId: null, skillTag: null, logs: loggedAt ? [{ minutes: actualMinutes, loggedAt, fromDone: false }] : [], ...more,
    })),
  });
const map = (...days: TrackerDaySummary[]) => new Map(days.map((d) => [d.date, d]));

describe("weeks", () => {
  it("run Monday to Sunday, also across a year", () => {
    expect(weekDays(TODAY)).toEqual(["2026-12-14", "2026-12-15", TODAY, "2026-12-17", "2026-12-18", "2026-12-19", "2026-12-20"]);
    expect(weekDays("2027-01-03")[0]).toBe("2026-12-28");
    const grid = monthsGrid(TODAY);
    expect([grid.length, grid[0][0], grid[12][6]]).toEqual([13, "2026-09-21", "2026-12-20"]);
  });
  it("add up a skill's days", () => {
    expect(minutesByWeek({ "2026-12-14": 30, [TODAY]: 15, "2026-12-13": 60, "2026-12-06": 99 }, TODAY, 2)).toEqual([60, 45]);
  });
});

describe("this week against last week", () => {
  const byDate = map(
    day("2026-12-07", [[60]]),
    day("2026-12-09", [[30, at("2026-12-09", 9)], [90, at("2026-12-09", 18)], [20, at("2026-12-10", 8)], [10]]),
    day("2026-12-11", [[200]]),
    day("2026-12-15", [[40]]),
    day(TODAY, [[25]])
  );
  it("compares at the same weekday and time", () => {
    const week = weekSoFar(byDate, TODAY, 15 * 60);
    expect(week).toMatchObject({ current: [0, 40, 65], minutes: 65, lastMinutes: 410 });
    expect(week.last).toEqual([60, 60, 210, 210, 410, 410, 410]);
    // Monday's hour + Wednesday without the evening's 90m; time entered the next day has no clock time, so it counts.
    expect(week.lastByNow).toBe(120);
    expect(weekSoFar(byDate, TODAY, 19 * 60).lastByNow).toBe(210);
  });
  it("waits for the clock, and starts at nothing on a Monday", () => {
    expect(weekSoFar(byDate, TODAY, null).lastByNow).toBeNull();
    expect(weekSoFar(byDate, "2026-12-14", 600)).toMatchObject({ current: [0], minutes: 0, lastByNow: 60 });
    expect(weekSoFar(new Map(), TODAY, 600)).toMatchObject({ minutes: 0, lastMinutes: 0, lastByNow: 0 });
  });
});

describe("the last 14 days", () => {
  it("leave today, days without a plan and days without a window out", () => {
    const byDate = map(
      day(TODAY, [[5]], {}, 480),
      day("2026-12-15", [[120], [60]], { done: true }, 240),
      day("2026-12-14", [], {}, 60),
      day("2026-12-02", [[60]]),
      day("2026-12-01", [[999]])
    );
    expect(recentDays(byDate, TODAY)).toEqual({ average: 120, done: 2, tasks: 3, available: 300, loggedOfAvailable: 180 });
    expect(recentDays(map(day(TODAY, [[5]])), TODAY)).toMatchObject({ average: null, tasks: 0, available: 0 });
  });
});

it("spaces grid lines so the last one covers the total", () => {
  expect([0, 61, 5 * 60, 20.6 * 60, 41 * 60].map(hourLines)).toEqual([[0.5, 1], [0.5, 1, 1.5], [2, 4, 6], [10, 20, 30], [20, 40, 60]]);
});

describe("a skill's ruler", () => {
  it("has a sensible number of ticks for any target", () => {
    const counts = [1, 3, 10, 40, 120, 121, 200, 250, 500, 1000, 1001, 10_000, 100_000].map((t) => skillTicks(t, 0).count);
    expect(counts).toEqual([4, 12, 20, 40, 120, 61, 100, 50, 100, 100, 101, 100, 100]);
  });
  it("lights the first tick with the first minute and the last only at the target", () => {
    expect([0, 1, 60 * 50, 60 * 99.9, 6000, 9999].map((m) => skillTicks(100, m).lit)).toEqual([0, 1, 50, 99, 100, 100]);
  });
});
