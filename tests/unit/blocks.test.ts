import { describe, expect, it } from "vitest";
import { adjustLogs, blockLadder, blockStates, keptTaps, withoutDoneLogs } from "@/lib/tracker";
import { BLOCK_PRESETS, type BlockTap } from "@/types/tracker";

type Task = { blockSize: number; estimateMinutes: number | null; actualMinutes: number; blockTaps: BlockTap[] };

const task = (estimateMinutes: number | null, actualMinutes = 0, blockSize = 40): Task => ({
  blockSize, estimateMinutes, actualMinutes, blockTaps: [],
});
const tap = (t: Task, i: number): Task => {
  const b = blockStates(t)[i];
  return { ...t, actualMinutes: t.actualMinutes + (b.done ? -b.tapMinutes : b.tapMinutes), blockTaps: b.tapsAfter };
};
const filled = (t: Task) => blockStates(t).map((b) => b.filled);

describe("blockLadder", () => {
  it("drops by 10, repeats to cover the estimate and trims the last block", () => {
    expect(blockLadder(40, null)).toEqual([40, 30, 20, 10]);
    expect(blockLadder(50, 60)).toEqual([50, 10]);
    expect(blockLadder(40, 125)).toEqual([40, 30, 20, 10, 25]);
  });
});

describe("tapping blocks", () => {
  it("works in any order; only the last open one finishes the task", () => {
    let t = tap(task(100), 3);
    expect(filled(t)).toEqual([0, 0, 0, 10]);
    expect(blockStates(t).some((b) => b.finishes)).toBe(false);
    t = tap(tap(t, 1), 2);
    expect(filled(t)).toEqual([0, 30, 20, 10]);
    expect(blockStates(t)[0].finishes).toBe(true);
    expect(filled(tap(t, 1))).toEqual([0, 0, 20, 10]);
  });

  it("tops up a block that has some time, and undoing gives back only that", () => {
    const t = tap(task(100, 15), 0);
    expect(t.actualMinutes).toBe(40);
    expect(filled(tap(t, 0))).toEqual([15, 0, 0, 0]);
  });

  it("holds an undone block open while other time waits", () => {
    const t = tap(task(100, 70), 0);
    expect(filled(t)).toEqual([0, 30, 0, 0]);
  });

  it("can't undo a block that extra time would fill again", () => {
    expect(blockStates(task(100, 115)).map((b) => b.canTap)).toEqual([true, true, true, false]);
  });

  it("opens the newest taps first when the time is lowered", () => {
    const t = tap(tap(task(100), 3), 1);
    expect(keptTaps({ ...t, actualMinutes: 20 })).toEqual([{ block: 3, minutes: 10 }]);
  });

  it("holds for thousands of random tap sequences", () => {
    // A fixed seed, so a failure can be repeated.
    let seed = 20261226;
    const same = (a: number[], b: number[]) => a.length === b.length && a.every((n, i) => n === b[i]);
    const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let round = 0; round < 5000; round++) {
      let t = task(10 + random(70) * 10 + (round % 3) * 5, 0, BLOCK_PRESETS[round % 3]);
      for (let step = 0; step < 8; step++) {
        if (random(5) === 0) {
          t = { ...t, actualMinutes: t.actualMinutes + 15 };
          continue;
        }
        const before = blockStates(t);
        const i = random(before.length);
        if (!before[i].canTap) continue;
        const next = tap(t, i);
        const after = blockStates(next);
        // Tapping one block never closes or opens another (undoing may let waiting time move on).
        const moved = before.some((b, j) => j !== i && (before[i].done ? b.done && !after[j].done : b.done !== after[j].done));
        const problem =
          (after[i].done === before[i].done && "the tapped block didn't change") ||
          (next.actualMinutes < 0 && "less than no time") ||
          (moved && "another block changed") ||
          (!before[i].done && !same(filled(tap(next, i)), filled(t)) && "undoing didn't bring it back");
        // `expect` only on a problem: hundreds of thousands of them are slow.
        if (problem) expect.fail(`${problem}: ${JSON.stringify({ t, i })}`);
        t = next;
      }
    }
  });
});

describe("time entries", () => {
  const log = (minutes: number, loggedAt: string, fromDone = false) => ({ minutes, loggedAt, fromDone });

  it("raising adds one, lowering trims the newest", () => {
    expect(adjustLogs([log(40, "a")], 40, 50, "now")).toEqual([log(40, "a"), log(10, "now")]);
    expect(adjustLogs([log(40, "a"), log(10, "b")], 50, 25, "now")).toEqual([log(25, "a")]);
  });

  it("undoing a block takes out its own entry", () => {
    expect(adjustLogs([log(40, "a"), log(10, "b")], 50, 10, "now", true)).toEqual([log(10, "b")]);
  });

  it("unticking drops the time finishing added", () => {
    expect(withoutDoneLogs({ actualMinutes: 50, logs: [log(20, "a"), log(30, "b", true)] })).toEqual({
      actualMinutes: 20,
      logs: [log(20, "a")],
    });
  });
});
