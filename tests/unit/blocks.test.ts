import { describe, expect, it } from "vitest";
import { adjustLogs, blockLadder, blockStates, carriedBlocks, carriedEstimate, keptTaps, withoutDoneLogs } from "@/lib/tracker";
import { BLOCK_PRESETS, type BlockTap, type EarlierBlock } from "@/types/tracker";

type Task = { blockSize: number; estimateMinutes: number | null; actualMinutes: number; blockTaps: BlockTap[]; earlierBlocks: EarlierBlock[] };

const task = (estimateMinutes: number | null, actualMinutes = 0, blockSize = 40): Task => ({
  blockSize, estimateMinutes, actualMinutes, blockTaps: [], earlierBlocks: [],
});
const tap = (t: Task, i: number): Task => {
  const b = blockStates(t)[i];
  return { ...t, actualMinutes: t.actualMinutes + (b.done ? -b.tapMinutes : b.tapMinutes), blockTaps: b.tapsAfter };
};
const filled = (t: Task) => blockStates(t).map((b) => b.filled);
const nextDay = (t: Task): Task => ({
  ...t, estimateMinutes: carriedEstimate(t.estimateMinutes, t.actualMinutes), actualMinutes: 0, blockTaps: [], earlierBlocks: carriedBlocks(t),
});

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
        if (random(8) === 0) {
          const carried = nextDay(t);
          const over = blockStates(t).every((b) => b.done);
          if (!same(filled(carried), over ? filled({ ...t, actualMinutes: 0, blockTaps: [], earlierBlocks: [] }) : filled(t))) {
            expect.fail(`the next day changed the blocks: ${JSON.stringify(t)}`);
          }
          t = carried;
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

describe("blocks on the next day", () => {
  it("stay where they were, ticked and locked; the rest can be finished", () => {
    let t = nextDay(tap(tap(task(100), 0), 3));
    expect(t.estimateMinutes).toBe(50);
    expect(blockStates(t).map((b) => [b.minutes, b.done, b.locked, b.canTap])).toEqual([
      [40, true, true, false],
      [30, false, false, true],
      [20, false, false, true],
      [10, true, true, false],
    ]);
    t = tap(t, 1);
    expect(t.actualMinutes).toBe(30);
    expect(blockStates(t)[2].finishes).toBe(true);
    t = nextDay(t);
    expect(t.estimateMinutes).toBe(20);
    expect(blockStates(t).map((b) => b.locked)).toEqual([true, true, false, true]);
  });

  it("a part-filled block keeps its part, and undoing leaves it", () => {
    const t = nextDay(task(100, 55));
    expect(filled(t)).toEqual([40, 15, 0, 0]);
    expect(blockStates(t)[1].tapMinutes).toBe(15);
    expect(filled(tap(tap(t, 1), 1))).toEqual([40, 15, 0, 0]);
  });

  it("another estimate keeps the earlier time, even when its block is gone", () => {
    const t = nextDay(tap(task(100), 3));
    expect(filled({ ...t, estimateMinutes: 110 })).toEqual([0, 0, 0, 10, 0]);
    expect(blockStates({ ...t, estimateMinutes: 50 }).map((b) => [b.minutes, b.filled])).toEqual([[40, 10], [20, 0]]);
  });

  it("start over when every block was full but the task wasn't finished", () => {
    expect(nextDay(task(100, 110))).toMatchObject({ estimateMinutes: 100, earlierBlocks: [] });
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
