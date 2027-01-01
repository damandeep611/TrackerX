import { describe, expect, it } from "vitest";
import { buildClockSegments, fitInWindow, fitsTwelveHours, formatClock, minuteToAngle, planAhead } from "@/lib/day-clock";
import { carriedEstimate, dateRange, dayLogCap, dayLogRoom, daysAgoLabel, estimateDrift, mondayOf, relativeDayLabel, shiftDate, summarizeDay } from "@/lib/tracker";
import type { TrackerTask } from "@/types/tracker";

const DAY = "2026-12-16";
const task = (id: string, more: Partial<TrackerTask> = {}): TrackerTask => ({
  id, title: id, estimateMinutes: null, actualMinutes: null, done: false, carry: true, carriedFrom: null,
  blockSize: null, blockTaps: [], earlierBlocks: [], skillId: null, skillTag: null, logs: [], ...more,
});
const at = (hour: number, minute = 0) => new Date(2026, 11, 16, hour, minute).toISOString();
const log = (minutes: number, loggedAt: string) => ({ minutes, loggedAt, fromDone: false });

describe("dates", () => {
  it("move across months, years and leap days", () => {
    expect(shiftDate("2026-12-31", 1)).toBe("2027-01-01");
    expect(shiftDate("2028-03-01", -1)).toBe("2028-02-29");
    expect(dateRange(3, "2026-03-01")).toEqual(["2026-02-27", "2026-02-28", "2026-03-01"]);
  });
  it("weeks start on Monday", () => {
    expect(["2026-12-14", DAY, "2026-12-20"].map(mondayOf)).toEqual(["2026-12-14", "2026-12-14", "2026-12-14"]);
  });
  it("read as words", () => {
    expect([DAY, "2026-12-15", "2026-12-17", "2026-11-17"].map((d) => relativeDayLabel(d, DAY)).slice(0, 3)).toEqual(["Today", "Yesterday", "Tomorrow"]);
    expect(daysAgoLabel("2026-12-13", DAY)).toBe("3 days ago");
    expect(daysAgoLabel("2026-12-13", DAY, true)).toBe("3d ago");
  });
});

describe("room left in a day", () => {
  it("today up to now, a past day 24h, a future day none", () => {
    expect([dayLogCap(DAY, DAY, 615), dayLogCap("2026-12-15", DAY, 615), dayLogCap("2026-12-17", DAY, 615)]).toEqual([615, 1440, 0]);
    expect(dayLogRoom(DAY, DAY, 600, [{ actualMinutes: 200 }, { actualMinutes: null }])).toBe(400);
    expect(dayLogRoom(DAY, DAY, 100, [{ actualMinutes: 200 }])).toBe(0);
  });
});

describe("estimates", () => {
  it("a carried task brings what's left, or all of it when it ran over", () => {
    expect([carriedEstimate(60, 20), carriedEstimate(60, 60), carriedEstimate(null, 20)]).toEqual([40, 60, null]);
  });
  it("only tasks with both times count toward the drift", () => {
    const day = summarizeDay({
      date: DAY, availableFrom: null, availableMinutes: null, currentTaskId: null, reminder: null, learned: null, closedAt: null, tomorrow: [],
      tasks: [task("a", { estimateMinutes: 60, actualMinutes: 90, done: true }), task("b", { estimateMinutes: 30 }), task("c", { actualMinutes: 15 })],
    });
    expect(day).toMatchObject({ plannedMinutes: 90, actualMinutes: 105, done: 1, total: 3, carriedOut: 2 });
    expect(estimateDrift([day])).toBe(50);
    expect(estimateDrift([])).toBeNull();
  });
});

describe("the dial", () => {
  const build = (tasks: TrackerTask[], nowMinute: number | null = null, start = 540, available: number | null = 480) =>
    buildClockSegments(tasks, start, available, { dayDate: DAY, nowMinute }).map((s) => [s.kind, s.from, s.to, s.over]);

  it("draws logged time ending when it was entered; an overlap moves the older one", () => {
    const tasks = [task("a", { actualMinutes: 60, logs: [log(60, at(11))] }), task("b", { actualMinutes: 30, logs: [log(30, at(11, 10))] })];
    expect(build(tasks)).toEqual([["logged", 580, 640, false], ["logged", 640, 670, false]]);
  });
  it("puts planned work after now and marks what passes the window", () => {
    expect(build([task("a", { estimateMinutes: 90 })], 960)).toEqual([["planned", 960, 1020, false], ["planned", 1020, 1050, true]]);
  });
  it("turns minutes into angles and times", () => {
    expect([minuteToAngle(360), minuteToAngle(180, "12h"), minuteToAngle(-60, "12h")]).toEqual([90, 90, 330]);
    expect([formatClock(545), formatClock(0, "12h"), formatClock(785, "12h"), formatClock(1445)]).toEqual(["09:05", "12:00 am", "1:05 pm", "00:05"]);
    expect([fitsTwelveHours(540, 720, []), fitsTwelveHours(540, 721, [])]).toEqual([true, false]);
  });
});

describe("the rest of today", () => {
  const day = { availableFrom: 540, availableMinutes: 480 }; // 9:00 to 17:00
  const next = [task("a", { estimateMinutes: 60, actualMinutes: 15 }), task("b", { estimateMinutes: 60 }), task("c"), task("d", { estimateMinutes: 10 })];

  it("gives each task a start time until one has no estimate", () => {
    const plan = planAhead(day, null, next, 900);
    expect(plan.items.map((i) => i.at)).toEqual([900, 945, 1005, null]);
    expect(plan).toMatchObject({ workLeft: 115, windowEnd: 1020, timeLeft: 120 });
  });
  it("counts what still fits before the window ends", () => {
    expect(fitInWindow(day, null, next, 900)).toEqual({ count: 2, windowEnd: 1020 });
    expect(fitInWindow(day, task("now", { estimateMinutes: 30 }), next, 900)?.count).toBe(1);
    expect(fitInWindow(day, null, next, 1100)?.count).toBe(0);
    expect(fitInWindow({ availableFrom: null, availableMinutes: null }, null, next, 900)).toBeNull();
  });
});
