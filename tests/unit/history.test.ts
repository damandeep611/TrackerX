import { describe, expect, it } from "vitest";
import { historyAxis, historyEntries, historyWeeks, loggedOn, NO_SKILL, usualHours } from "@/lib/history";
import { shiftDate, summarizeDay } from "@/lib/tracker";

/** A Wednesday. */
const TODAY = "2026-12-16";
/** Local time, as the browser reads it. */
const at = (date: string, time: string) => new Date(`${date}T${time}:00`).toISOString();

type Task = { title?: string; minutes?: number; end?: string; skillId?: string; done?: boolean };
const day = (date: string, tasks: Task[], window: [from: number, minutes: number] | null = null) =>
  summarizeDay({
    date, availableFrom: window?.[0] ?? null, availableMinutes: window?.[1] ?? null, currentTaskId: null, reminder: null, learned: null, closedAt: null, tomorrow: [],
    tasks: tasks.map(({ title = "t", minutes, end, skillId = null, done = false }, i) => ({
      id: `${date}-${i}`, title, estimateMinutes: 30, actualMinutes: minutes ?? null, done, carry: true, carriedFrom: null, blockSize: null, blockTaps: [], earlierBlocks: [],
      skillId, skillTag: null, logs: minutes && end ? [{ minutes, loggedAt: end, fromDone: false }] : [],
    })),
  });
const lines = (...days: Parameters<typeof historyWeeks>[0][number][]) => historyWeeks(days, TODAY).flatMap((w) => w.days);

describe("history", () => {
  it("lists every day from the first planned one, in weeks, newest first", () => {
    const weeks = historyWeeks([day("2026-12-11", [{ minutes: 30 }]), day("2026-12-01", []), day("2026-12-17", [{}])], TODAY);
    expect(weeks.map((w) => [w.monday, w.days.length])).toEqual([["2026-12-14", 3], ["2026-12-07", 3]]);
    expect(weeks[1].days.map((d) => [d.date, d.day !== null])).toEqual([["2026-12-13", false], ["2026-12-12", false], ["2026-12-11", true]]);
    expect(historyWeeks([], TODAY)).toEqual([]);
  });

  it("draws time where it was logged, in one piece past the window", () => {
    const [l] = lines(day(TODAY, [{ minutes: 60, end: at(TODAY, "10:30"), skillId: "pg" }, { minutes: 20, end: at(TODAY, "12:00") }], [600, 120]));
    expect(l.marks).toEqual([{ from: 570, to: 630, task: 0, skill: "pg" }, { from: 700, to: 720, task: 1, skill: NO_SKILL }]);
    expect(l.window).toEqual({ from: 600, to: 720 });
  });

  it("counts everything or one skill", () => {
    const [l] = lines(day(TODAY, [{ minutes: 60, skillId: "pg" }, { minutes: 20 }, { skillId: "pg" }]));
    expect([loggedOn(l, null), loggedOn(l, "pg"), loggedOn(l, NO_SKILL), loggedOn(l, "es")]).toEqual([80, 60, 20, 0]);
  });

  it("keeps the hours whole, at least six and inside the day", () => {
    expect(historyAxis([])).toMatchObject({ from: 420, to: 1320 });
    expect(historyAxis(lines(day(TODAY, [{ minutes: 30, end: at(TODAY, "10:45") }])))).toMatchObject({ from: 600, to: 960, ticks: [600, 720, 840, 960] });
    expect(historyAxis(lines(day(TODAY, [{ minutes: 30, end: at(TODAY, "23:45") }])))).toMatchObject({ from: 1080, to: 1440 });
  });

  it("names the busiest hours once five days have time, for the skill too", () => {
    const some = (n: number) => lines(...Array.from({ length: n }, (_, i) => {
      const d = shiftDate(TODAY, -i);
      return day(d, [{ minutes: 120, end: at(d, "11:00"), skillId: "pg" }, { minutes: 30, end: at(d, "18:00") }]);
    }));
    const usual = (n: number, filter: string | null) => usualHours(some(n), historyAxis(some(n)), filter);
    expect(usual(4, null).peakFrom).toBeNull();
    expect(usual(5, "pg").peakFrom).toBe(540);
    expect(usual(5, "es")).toMatchObject({ peakFrom: null });
    expect(Math.max(...usual(5, "es").bins)).toBe(0);
  });

  it("lists a day's tasks by when they began, the ones without time last", () => {
    const [l] = lines(day(TODAY, [
      { title: "open" },
      { title: "late", minutes: 30, end: at(TODAY, "15:00"), done: true },
      { title: "no clock", minutes: 10 },
      { title: "added later", minutes: 10, end: at("2026-12-18", "09:00") },
      { title: "early", minutes: 60, end: at(TODAY, "09:00") },
    ]));
    const { worked, untouched } = historyEntries(l);
    expect(worked.map((t) => [t.title, t.at])).toEqual([["early", 480], ["late", 870], ["no clock", null], ["added later", null]]);
    expect(untouched.map((t) => t.title)).toEqual(["open"]);
  });
});
