import { describe, expect, it } from "vitest";
import { formatDuration, localDateKey, parseDuration } from "@/lib/duration";
import { parseTrackerDuration, splitTitleTime } from "@/lib/tracker";

describe("parseDuration", () => {
  it.each([
    ["45", 45], ["45m", 45], ["45 min", 45], ["1h", 60], ["1.5h", 90], ["1h30", 90], ["1h 30m", 90], ["1:30", 90], [" 2H ", 120],
  ])("%s", (text, minutes) => expect(parseDuration(text)).toBe(minutes));

  it.each(["", "0", "0m", "abc", "-5", "1:75", "h", "1h30x"])("refuses %j", (text) => expect(parseDuration(text)).toBeNull());
});

describe("parseTrackerDuration", () => {
  it.each([["1 hour", 60], ["1.5 hour", 90], ["3hours", 180], ["45 mins", 45], ["1:45 hours", 105], ["1 hour 30 min", 90], ["12h", 720]])(
    "%s",
    (text, minutes) => expect(parseTrackerDuration(text)).toBe(minutes)
  );
  it("stops at the longest a task can take", () => expect(parseTrackerDuration("12h 1m")).toBeNull());
});

describe("a time at the end of a title", () => {
  it.each([
    ["Fix auth bug 1h30", "Fix auth bug", 90],
    ["Gym - 1h", "Gym", 60],
    ["Read (45m)", "Read", 45],
    ["Call ~2 hours", "Call", 120],
  ])("%s", (text, title, minutes) => expect(splitTitleTime(text)).toEqual({ title, minutes }));

  it.each(["Read chapter 5", "Standup at 10:30", "1h", "Marathon 13h", "Fix h1"])("leaves %j alone", (text) =>
    expect(splitTitleTime(text)).toBeNull()
  );
});

it("formatDuration", () => {
  expect([0, 45, 60, 95].map(formatDuration)).toEqual(["0m", "45m", "1h", "1h 35m"]);
});

it("localDateKey uses the local calendar", () => {
  expect(localDateKey(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
});
