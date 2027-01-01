import { describe, expect, it } from "vitest";
import { currentStretch, dateAtPace, recentTitles, sandboxColors, sandboxStretches, sessionLayers, stretchGoal, usualLength } from "@/lib/sandbox-stack";

const log = (id: string, minutes: number, date = "2026-12-16", title: string | null = null, time = "09") => ({ id, title, minutes, date, createdAt: `${date}T${time}:00:00.000Z` });

describe("a sandbox's colour", () => {
  it("goes by when it was made, whatever the list's order, and repeats after eight", () => {
    const list = Array.from({ length: 9 }, (_, i) => ({ id: `s${i}`, createdAt: `2026-01-0${i + 1}` }));
    const colors = sandboxColors(list);
    expect(sandboxColors([...list].reverse())).toEqual(colors);
    expect(new Set(Object.values(colors)).size).toBe(8);
    expect(colors.s8).toBe(colors.s0);
    // A newer one doesn't change the others.
    expect(sandboxColors([...list, { id: "new", createdAt: "2026-02-01" }])).toMatchObject(colors);
  });
});

describe("stretches", () => {
  const named = [{ hourMark: 20, label: "MVP" }];
  it("run to the target, also when it isn't a multiple of 20h", () => {
    const s = sandboxStretches(50, 1300, named);
    expect(s.map((x) => [x.name, x.from, x.to, x.nameable])).toEqual([["MVP", 0, 1200, true], ["20 to 40h", 1200, 2400, true], ["40 to 50h", 2400, 3000, false]]);
    expect(currentStretch(s, 1300)).toBe(1);
    expect(currentStretch(s, 1200)).toBe(1);
    expect(s.map((x) => stretchGoal(x, 50))).toEqual(["MVP", "the 40h mark", "your 50h target"]);
  });
  it("go on past a reached target, always with room for the next session", () => {
    for (const [total, to] of [[2400, 3600], [3599, 3600], [3600, 4800], [9000, 9600]]) {
      const s = sandboxStretches(40, total, []);
      expect(s.at(-1)).toMatchObject({ beyond: true, from: 2400, to });
      expect(currentStretch(s, total)).toBe(s.length - 1);
    }
    expect(sandboxStretches(40, 2399, []).some((x) => x.beyond)).toBe(false);
  });
});

describe("layers", () => {
  it("stack sessions oldest first, over the time that isn't loaded", () => {
    const { earlier, layers } = sessionLayers([log("c", 30, "2026-12-16", null, "12"), log("b", 20), log("a", 60, "2026-12-10")], 200);
    expect(earlier).toBe(90);
    expect(layers.map((l) => [l.log.id, l.from, l.to])).toEqual([["a", 90, 150], ["b", 150, 170], ["c", 170, 200]]);
  });
});

describe("logging again", () => {
  const logs = [log("5", 50, undefined, "Sync"), log("4", 33, undefined, "sync"), log("3", 10), log("2", 90, undefined, "Grid"), log("1", 40, undefined, "Sync"), log("0", 180, undefined, "Sync")];
  it("offers each title once, newest first", () => {
    expect(recentTitles(logs, 4)).toEqual(["Sync", "Grid"]);
    expect(recentTitles(logs, 1)).toEqual(["Sync"]);
  });
  it("takes the usual length from the last three, to 5 minutes", () => {
    expect(usualLength(logs, "Sync")).toBe(40);
    expect(usualLength([log("a", 1, undefined, "x")], "X")).toBe(5);
    expect(usualLength(logs, "new")).toBeNull();
  });
});

it("gives a date only with a pace", () => {
  expect(dateAtPace(120, 60, "2026-12-16")).toBe("30 Dec 2026");
  expect(dateAtPace(120, 0, "2026-12-16")).toBeNull();
  expect(dateAtPace(6_000_000, 0.25, "2026-12-16")).toBeNull();
});
