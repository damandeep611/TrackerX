import { describe, expect, it } from "vitest";
import {
  daysAtPace,
  daysInWords,
  finishDate,
  MAX_FORECAST_DAYS,
  minutesForDate,
  paceInWords,
  planDates,
  planFinish,
  recentPace,
  sessionsWithin,
  skillForecast,
  type PlanRhythm,
} from "@/lib/forecast";
import { shiftDate } from "@/lib/tracker";

/** A Wednesday. */
const TODAY = "2026-12-16";
const ago = (n: number) => shiftDate(TODAY, -n);
const days = (...list: [ago: number, minutes: number][]) => new Map(list.map(([n, m]) => [ago(n), m]));
const everyDay = (from: number, to: number, minutes: number) =>
  new Map(Array.from({ length: from - to + 1 }, (_, i) => [ago(to + i), minutes]));
const forecast = (byDay: Map<string, number>, targetHours = 100, totalMinutes?: number) =>
  skillForecast({
    today: TODAY,
    targetHours,
    totalMinutes: totalMinutes ?? [...byDay.values()].reduce((a, b) => a + b, 0),
    lastLogged: [...byDay.keys()].sort().at(-1) ?? null,
    pace: recentPace(byDay, TODAY),
  });

describe("the recent pace", () => {
  it("is the average of the last 4 weeks", () => {
    expect(recentPace(everyDay(60, 0, 30), TODAY)).toEqual({ weeklyMinutes: 210, runDays: 28 });
    // A quiet week inside the run counts.
    expect(recentPace(days([27, 120], [20, 120], [11, 120], [4, 120]), TODAY).weeklyMinutes).toBe(120);
  });
  it("doesn't spread a new skill's time over weeks before it began", () => {
    expect(recentPace(days([13, 60], [6, 60], [0, 60]), TODAY)).toEqual({ weeklyMinutes: 90, runDays: 14 });
    // One good day is a week's work, not a seventh of it.
    expect(recentPace(days([0, 180]), TODAY)).toEqual({ weeklyMinutes: 180, runDays: 1 });
  });
  it("starts again after a hold", () => {
    expect(recentPace(days([15, 600], [1, 60], [0, 60]), TODAY)).toEqual({ weeklyMinutes: 120, runDays: 2 });
    expect(recentPace(days([10, 60], [0, 60]), TODAY).runDays).toBe(11);
  });
  it("is nothing while on hold, or for time dated later", () => {
    expect(recentPace(days([11, 60]), TODAY).weeklyMinutes).toBe(0);
    expect(recentPace(new Map(), TODAY).weeklyMinutes).toBe(0);
    expect(recentPace(days([-1, 60]), TODAY).weeklyMinutes).toBe(0);
  });
});

describe("the forecast", () => {
  it("gives days and the date that many days away", () => {
    expect(forecast(everyDay(27, 0, 30), 15)).toMatchObject({ state: "active", days: 2, date: "2026-12-18", earlyDays: null });
  });
  it("turns off after more than 10 days, and calls it abandoned after more than 30", () => {
    expect(forecast(days([10, 60])).state).toBe("active");
    expect(forecast(days([11, 60]))).toMatchObject({ state: "hold", quietDays: 11, lastLogged: ago(11) });
    expect(forecast(days([30, 60])).state).toBe("hold");
    expect(forecast(days([31, 60])).state).toBe("abandoned");
  });
  it("says reached at the target and past it, quiet or not", () => {
    expect(forecast(days([0, 60]), 1)).toEqual({ state: "reached", overMinutes: 0 });
    expect(forecast(days([90, 90]), 1)).toEqual({ state: "reached", overMinutes: 30 });
  });
  it("waits for the first log, and calls the first two weeks a guess", () => {
    expect(forecast(new Map())).toEqual({ state: "new", remainingMinutes: 6000 });
    expect(forecast(days([2, 60], [0, 60]))).toMatchObject({ earlyDays: 3 });
  });
  it("gives no date past 5 years, however small the pace", () => {
    expect(forecast(days([0, 1]), 100_000)).toMatchObject({ state: "active", days: null, date: null });
    expect(daysAtPace(6_000_000, 0.25)).toBeNull();
  });
  it("never says 0 days while there's work left, and doesn't add a day to an exact one", () => {
    expect(daysAtPace(1, 10_000)).toBe(1);
    expect(daysAtPace(120, 60)).toBe(14);
    expect(daysAtPace(0.3 * 7, 0.1 * 7)).toBe(21);
  });
});

describe("a plan", () => {
  it("counts real sessions from tomorrow", () => {
    expect(planFinish(60, 60, 7, TODAY)).toEqual({ sessions: 1, days: 1, date: "2026-12-17" });
    expect(planFinish(61, 60, 7, TODAY)).toMatchObject({ sessions: 2, days: 2 });
    // Thu, Fri, then Monday.
    expect(planFinish(180, 60, 5, TODAY)).toMatchObject({ sessions: 3, date: "2026-12-21" });
    expect(planFinish(60, 60, 5, "2026-12-18").date).toBe("2026-12-21");
    expect(planFinish(360, 60, 3, TODAY)).toMatchObject({ sessions: 6, days: 12 });
  });
  it("gives no date past 5 years", () => {
    expect(planFinish(6_000_000, 5, 3, TODAY)).toMatchObject({ days: null, date: null });
  });
  it("made from a date is done by that date, and 5 minutes less isn't", () => {
    for (const rhythm of [7, 5, 3] as PlanRhythm[]) {
      for (const remaining of [1, 59, 600, 2250, 5999, 40_000]) {
        for (let d = 1; d <= 400; d += 3) {
          const minutes = minutesForDate(remaining, rhythm, TODAY, shiftDate(TODAY, d));
          if (minutes === null) continue;
          expect(minutes % 5).toBe(0);
          expect(planFinish(remaining, minutes, rhythm, TODAY).days).toBeLessThanOrEqual(d);
          if (minutes > 5) expect(planFinish(remaining, minutes - 5, rhythm, TODAY).days).toBeGreaterThan(d);
        }
      }
    }
  });
  it("counts sessions the same both ways", () => {
    for (const rhythm of [7, 5, 3] as PlanRhythm[]) {
      for (let n = 1; n < 60; n++) {
        const { days: last } = planFinish(n, 1, rhythm, TODAY);
        expect(sessionsWithin(last!, rhythm, TODAY)).toBe(n);
        expect(sessionsWithin(last! - 1, rhythm, TODAY)).toBe(n - 1);
      }
    }
  });
  it("offers month ends it can reach, without repeats", () => {
    expect(planDates(2250, 7, TODAY)).toEqual([
      { date: "2026-12-31", minutes: 150 },
      { date: "2027-01-31", minutes: 50 },
      { date: "2027-02-28", minutes: 35 },
    ]);
    // Too much for the next month ends: the first ones that work.
    const far = planDates(30_000, 7, TODAY);
    // 167 days of 3h end on 1 June, so May is out.
    expect(far[0]).toEqual({ date: "2027-06-30", minutes: 155 });
    expect(far.every((d) => d.minutes <= 180)).toBe(true);
    // Nearly done: one small plan, not three the same.
    expect(planDates(10, 7, TODAY)).toEqual([{ date: "2026-12-31", minutes: 5 }]);
    // Out of reach.
    expect(planDates(6_000_000, 7, TODAY)).toEqual([]);
    // On a month's last day, that day has no session left.
    expect(planDates(60, 7, "2026-12-31")[0].date).toBe("2027-01-31");
  });
});

it("words far dates and small paces without false precision", () => {
  expect([1, 73, 365, 430, 913, MAX_FORECAST_DAYS].map((d) => Object.values(daysInWords(d)).join(" "))).toEqual([
    "1 day",
    "73 days",
    "365 days",
    "14 months",
    "2.5 years",
    "5 years",
  ]);
  expect([finishDate("2027-03-07", TODAY), finishDate("2028-03-07", TODAY)]).toEqual(["7 Mar 2027", "Mar 2028"]);
  expect([0.25, 1, 59.4, 59.8, 216].map(paceInWords)).toEqual(["under 1m", "1m", "59m", "1h", "3.6h"]);
});
