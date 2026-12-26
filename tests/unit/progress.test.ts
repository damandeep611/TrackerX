import { describe, expect, it } from "vitest";
import { buildProjectInsights, computeStreak, etaAtPace, formatHours, lastNDays, percentChange, projectEta, summarize } from "@/lib/insights";
import { buildMarkers, markerStep, stretchMarkers } from "@/lib/milestones";

const today = new Date("2026-12-16T00:00:00Z");

describe("streak", () => {
  it("counts back from today, and stays alive until today ends", () => {
    expect(computeStreak([0, 5, 5, 5])).toEqual({ current: 3, best: 3, activeToday: true });
    expect(computeStreak([5, 5, 5, 5, 0, 5, 5, 0])).toEqual({ current: 2, best: 4, activeToday: false });
    expect(computeStreak([5, 5, 0, 0])).toEqual({ current: 0, best: 2, activeToday: false });
    expect(computeStreak([])).toEqual({ current: 0, best: 0, activeToday: false });
  });
});

describe("totals", () => {
  const byDay = new Map([["2026-12-16", 30], ["2026-12-10", 60], ["2026-12-09", 45], ["2026-11-19", 10], ["2026-11-18", 99]]);

  it("compare the last 7 days with the 7 before", () => {
    const s = summarize(byDay, today);
    expect(s.last7).toMatchObject({ minutes: 90, prevMinutes: 45 });
    expect(s.daily28).toHaveLength(28);
    expect(s.consistency).toMatchObject({ activeDays: 4, prevActiveDays: 1 });
  });
  it("group into 8 weeks ending today", () => {
    const { weekly } = buildProjectInsights(byDay, { minutes: 244, last: "2026-12-16" }, today);
    expect(weekly.map((w) => w.minutes)).toEqual([0, 0, 0, 99, 10, 0, 45, 90]);
    expect(weekly.at(-1)).toMatchObject({ start: "2026-12-10", end: "2026-12-16" });
  });
  it("days run up to today", () => expect(lastNDays(3, today)).toEqual(["2026-12-14", "2026-12-15", "2026-12-16"]));
});

describe("finish date", () => {
  it("follows the pace of the last 4 weeks", () => {
    const insights = buildProjectInsights(new Map([["2026-12-16", 240]]), { minutes: 240, last: "2026-12-16" }, today);
    expect(projectEta(insights, 6)).toEqual({ weeklyMinutes: 60, remainingMinutes: 120, weeks: 2, date: "2026-12-30" });
    expect(projectEta(insights, 4)).toMatchObject({ remainingMinutes: 0, date: null });
    expect(etaAtPace("2026-12-16", 60, 0)).toBeNull();
  });
});

it("reads hours and changes", () => {
  expect([45, 60, 210, 90.4].map(formatHours)).toEqual(["45m", "1h", "3.5h", "1.5h"]);
  expect([percentChange(150, 100), percentChange(5, 0)]).toEqual([50, undefined]);
});

describe("milestones", () => {
  it("stand every 20h, with names, and one is next", () => {
    expect(buildMarkers(60, 25 * 60, [{ hourMark: 40, label: "MVP" }])).toEqual([
      { hourMark: 20, label: null, reached: true, next: false },
      { hourMark: 40, label: "MVP", reached: false, next: true },
      { hourMark: 60, label: null, reached: false, next: false },
    ]);
  });
  it("spread out for a huge target and always end at the target", () => {
    expect([markerStep(480), markerStep(500)]).toEqual([20, 40]);
    expect(stretchMarkers(50, 0, []).map((m) => m.hourMark)).toEqual([20, 40, 50]);
    expect(stretchMarkers(10, 0, [])).toEqual([{ hourMark: 10, label: null, reached: false, next: true }]);
  });
});
