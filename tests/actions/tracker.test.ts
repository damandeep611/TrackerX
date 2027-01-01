import { describe, expect, it, vi } from "vitest";
import { updateSettings } from "@/actions/settingsActions";
import {
  addBacklogItem,
  addTomorrowItem,
  addTrackerTask,
  closeTrackerDay,
  completeTrackerTask,
  deleteTrackerTask,
  dismissCarryIn,
  getTrackerBacklog,
  getTrackerDay,
  getTrackerHistory,
  importCarryIn,
  moveTaskToBacklog,
  pullBacklogItems,
  reopenTrackerDay,
  reorderTrackerTasks,
  setCurrentTask,
  updateTrackerDay,
  updateTrackerTask,
} from "@/actions/trackerActions";
import { blockStates, shiftDate } from "@/lib/tracker";
import { session } from "../support/session";
import { dayOf, ok, refused, taskNamed, TODAY, TOMORROW, freshWorld, YESTERDAY } from "../support/world";

freshWorld();

type NewTask = Omit<Parameters<typeof addTrackerTask>[0], "date" | "title">;

const add = async (title: string, more: NewTask = {}, date = TODAY) =>
  (await ok(addTrackerTask({ date, title, ...more }))).task;
const setTime = (taskId: string, actualMinutes: number | null) => updateTrackerTask({ taskId, patch: { actualMinutes } });
const titles = async (date = TODAY) => (await dayOf(date)).tasks.map((t) => t.title);
const minutesOf = (logs: { minutes: number }[]) => logs.map((l) => l.minutes);

describe("tasks", () => {
  it("are added at the end, or where a deleted one was", async () => {
    await add("one");
    const two = await add("two");
    await add("three");
    await ok(deleteTrackerTask(two.id));
    await add("two", { index: 1 });
    expect(await titles()).toEqual(["one", "two", "three"]);
  });

  it("keep their order when some ids are missing, repeated or unknown", async () => {
    const [a, b, c] = [await add("a"), await add("b"), await add("c")];
    const unknown = "00000000-0000-4000-8000-000000000000";
    await ok(reorderTrackerTasks({ date: TODAY, orderedIds: [c.id, unknown, c.id, a.id] }));
    expect(await titles()).toEqual(["c", "a", "b"]);
    expect(b.id).toBeTruthy();
  });

  it("come back from a delete with their time, logs and blocks", async () => {
    const logs = [{ minutes: 10, loggedAt: "2026-12-16T10:00:00.000Z", fromDone: false }];
    const blockTaps = [{ block: 4, minutes: 10 }];
    const earlierBlocks = [{ block: 0, minutes: 50 }];
    await add("back", { actualMinutes: 10, blockSize: 50, blockTaps, earlierBlocks, logs });
    expect(await taskNamed("back")).toMatchObject({ actualMinutes: 10, blockSize: 50, blockTaps, earlierBlocks, logs });
  });

  it("refuse input the app never sends", async () => {
    const { id } = await add("a");
    expect(await refused(addTrackerTask({ date: TODAY, title: "   " }))).toBe("Invalid input");
    expect(await refused(addTrackerTask({ date: "2026-02-30", title: "x" }))).toBe("Invalid input");
    expect(await refused(addTrackerTask({ date: TODAY, title: "x".repeat(601) }))).toBe("Invalid input");
    expect(await refused(setTime(id, 721))).toBe("Invalid input");
    expect(await refused(setTime(id, -5))).toBe("Invalid input");
    expect(await refused(updateTrackerTask({ taskId: id, patch: { blockSize: 60 } }))).toBe("Invalid input");
    expect(await refused(deleteTrackerTask("not-an-id"))).toBe("Invalid input");
  });
});

describe("logged time", () => {
  it("adds one entry per increase and trims the newest when lowered", async () => {
    const { id } = await add("a");
    await ok(setTime(id, 40));
    await ok(setTime(id, 55));
    await ok(setTime(id, 75));
    expect(minutesOf((await taskNamed("a")).logs)).toEqual([40, 15, 20]);
    await ok(setTime(id, 50));
    expect(minutesOf((await taskNamed("a")).logs)).toEqual([40, 10]);
    await ok(setTime(id, null));
    expect(await taskNamed("a")).toMatchObject({ actualMinutes: null, logs: [] });
  });

  it("can't pass the minutes since midnight today (+2 for the browser's clock)", async () => {
    // 15:00 = 900 minutes.
    const [a, b] = [await add("a"), await add("b")];
    await ok(setTime(a.id, 700));
    expect(await refused(setTime(b.id, 203))).toBe("Only 3h 22m of today is left to log so far");
    await ok(setTime(b.id, 202));
    expect(await refused(completeTrackerTask({ taskId: b.id, minutes: 1 }))).toBe("Everything up to now is already logged");
    expect(await taskNamed("b")).toMatchObject({ actualMinutes: 202, done: false });
  });

  it("follows the user's time zone, not the server's", async () => {
    session.timeZone = "Pacific/Auckland"; // already 04:00 on the 17th
    const { id } = await add("early", {}, TOMORROW);
    await ok(setTime(id, 240));
    expect(await refused(setTime(id, 243))).toMatch(/left to log/);
  });

  it("holds 24h on a past day and nothing on a future one", async () => {
    const [a, b, c] = [await add("a", {}, YESTERDAY), await add("b", {}, YESTERDAY), await add("c", {}, YESTERDAY)];
    await ok(setTime(a.id, 720));
    await ok(setTime(b.id, 720));
    expect(await refused(setTime(c.id, 1))).toBe("This day already has 24h logged");
    const later = await add("later", {}, TOMORROW);
    await refused(setTime(later.id, 1));
  });
});

describe("finishing a task", () => {
  it("logs the time, ticks it and lets go of the current task", async () => {
    const { id } = await add("a", { estimateMinutes: 60 });
    await ok(setCurrentTask({ date: TODAY, taskId: id }));
    expect((await dayOf()).currentTaskId).toBe(id);
    await ok(completeTrackerTask({ taskId: id, minutes: 45 }));
    expect(await taskNamed("a")).toMatchObject({ done: true, actualMinutes: 45, logs: [{ minutes: 45, fromDone: true }] });
    expect((await dayOf()).currentTaskId).toBeNull();
  });

  it("unticking takes back only the time finishing added", async () => {
    const { id } = await add("a");
    await ok(setTime(id, 20));
    await ok(completeTrackerTask({ taskId: id, minutes: 30 }));
    await ok(updateTrackerTask({ taskId: id, patch: { done: false } }));
    expect(await taskNamed("a")).toMatchObject({ done: false, actualMinutes: 20, logs: [{ minutes: 20, fromDone: false }] });
  });

  it("stops at 12h for one task", async () => {
    const { id } = await add("long", {}, YESTERDAY);
    await ok(setTime(id, 700));
    await ok(completeTrackerTask({ taskId: id, minutes: 60 }));
    expect((await taskNamed("long", YESTERDAY)).actualMinutes).toBe(720);
  });

  it("a finished task can't become the current one", async () => {
    const { id } = await add("a", { done: true });
    await refused(setCurrentTask({ date: TODAY, taskId: id }));
  });
});

describe("time blocks", () => {
  /** Taps chip `i` the way the page does. */
  const tap = async (i: number) => {
    const task = await taskNamed("blocks");
    const b = blockStates(task)[i];
    await ok(
      updateTrackerTask({
        taskId: task.id,
        patch: { actualMinutes: (task.actualMinutes ?? 0) + (b.done ? -b.tapMinutes : b.tapMinutes) || null, blockTaps: b.tapsAfter },
      })
    );
  };
  const done = async () => blockStates(await taskNamed("blocks")).flatMap((b) => (b.done ? [b.minutes] : []));

  it("can be tapped in any order and undone one by one", async () => {
    await add("blocks", { estimateMinutes: 100, blockSize: 40 }); // 40 30 20 10
    await tap(3);
    expect(await done()).toEqual([10]);
    await tap(1);
    await tap(2);
    expect(await done()).toEqual([30, 20, 10]);
    expect((await taskNamed("blocks")).actualMinutes).toBe(60);
    await tap(1);
    expect(await done()).toEqual([20, 10]);
    // The undone chip's own entry went, the later one stayed.
    expect(minutesOf((await taskNamed("blocks")).logs)).toEqual([10, 20]);
    expect((await taskNamed("blocks")).done).toBe(false);
  });

  it("lowering the time by hand opens the newest taps first", async () => {
    const { id } = await add("blocks", { estimateMinutes: 100, blockSize: 40 });
    await tap(3);
    await tap(1);
    await ok(setTime(id, 10));
    expect(await done()).toEqual([10]);
    expect((await taskNamed("blocks")).blockTaps).toEqual([{ block: 3, minutes: 10 }]);
  });
});

describe("closing the day", () => {
  it("moves the ticked open tasks to Tomorrow and locks the tasks", async () => {
    const open = await add("open", { estimateMinutes: 60 });
    await ok(setTime(open.id, 20));
    await add("finished", { done: true });
    await add("dropped", { carry: false });
    await add("older", { carriedFrom: "2026-12-10" });
    await ok(addTomorrowItem({ date: TODAY, title: "typed" }));
    await ok(setCurrentTask({ date: TODAY, taskId: open.id }));

    expect(await ok(closeTrackerDay({ date: TODAY }))).toMatchObject({ moved: 2 });
    const day = await dayOf();
    expect(day.closedAt).not.toBeNull();
    expect(day.currentTaskId).toBeNull();
    expect(day.tomorrow.map((t) => [t.title, t.estimateMinutes, t.carriedFrom])).toEqual([
      ["typed", null, null],
      ["open", 40, TODAY],
      ["older", null, "2026-12-10"],
    ]);

    const closed = /This day is closed/;
    expect(await refused(addTrackerTask({ date: TODAY, title: "x" }))).toMatch(closed);
    expect(await refused(setTime(open.id, 30))).toMatch(closed);
    expect(await refused(completeTrackerTask({ taskId: open.id, minutes: 5 }))).toMatch(closed);
    expect(await refused(deleteTrackerTask(open.id))).toMatch(closed);
    expect(await refused(reorderTrackerTasks({ date: TODAY, orderedIds: [open.id] }))).toMatch(closed);
    expect(await refused(setCurrentTask({ date: TODAY, taskId: open.id }))).toMatch(closed);
    expect(await refused(moveTaskToBacklog(open.id))).toMatch(closed);
    expect(await refused(importCarryIn({ date: TODAY }))).toMatch(closed);
    // The note and what you learned stay editable.
    await ok(updateTrackerDay({ date: TODAY, patch: { learned: "rest more" } }));
  });

  it("changes nothing the second time, and reopening takes back only what it moved", async () => {
    await add("open");
    await ok(addTomorrowItem({ date: TODAY, title: "typed" }));
    await ok(closeTrackerDay({ date: TODAY }));
    expect(await ok(closeTrackerDay({ date: TODAY }))).toMatchObject({ moved: 0 });
    await ok(reopenTrackerDay({ date: TODAY }));
    const day = await dayOf();
    expect(day.closedAt).toBeNull();
    expect(day.tomorrow.map((t) => t.title)).toEqual(["typed"]);
    await add("works again");
  });
});

describe("from yesterday", () => {
  it("brings the plan first, then the unfinished tasks, without repeats", async () => {
    await add("Write report", { estimateMinutes: 90, carriedFrom: "2026-12-12" }, YESTERDAY);
    await add("Gym", { blockSize: 50 }, YESTERDAY);
    await add("Finished", { done: true }, YESTERDAY);
    await add("Not carried", { carry: false }, YESTERDAY);
    await ok(addTomorrowItem({ date: YESTERDAY, title: "Call bank" }));
    await ok(addTomorrowItem({ date: YESTERDAY, title: "write REPORT" }));
    await add("gym");

    expect((await getTrackerDay(TODAY)).carryIn?.fromDate).toBe(YESTERDAY);
    expect(await ok(importCarryIn({ date: TODAY }))).toMatchObject({ added: 2 });
    expect((await dayOf()).tasks.map((t) => [t.title, t.estimateMinutes, t.carriedFrom])).toEqual([
      ["gym", null, null],
      ["Call bank", null, null],
      ["write REPORT", 90, "2026-12-12"],
    ]);
    expect((await getTrackerDay(TODAY)).carryIn).toBeNull();
  });

  it("reads only the Tomorrow list of a closed day, so nothing comes twice", async () => {
    await add("open", {}, YESTERDAY);
    await ok(closeTrackerDay({ date: YESTERDAY }));
    const { carryIn } = await getTrackerDay(TODAY);
    expect(carryIn?.carried).toEqual([]);
    expect(carryIn?.planned.map((p) => p.title)).toEqual(["open"]);
    expect(await ok(importCarryIn({ date: TODAY }))).toMatchObject({ added: 1 });
    expect((await taskNamed("open")).carriedFrom).toBe(YESTERDAY);
  });

  it.each([["left open", false], ["closed", true]])("keeps done blocks and asks only for the rest (day %s)", async (_, close) => {
    const more = { estimateMinutes: 100, blockSize: 40, actualMinutes: 40, blockTaps: [{ block: 0, minutes: 40 }] };
    await add("blocks", more, YESTERDAY);
    await add("plain", { estimateMinutes: 60, actualMinutes: 20 }, YESTERDAY);
    if (close) await ok(closeTrackerDay({ date: YESTERDAY }));
    await ok(importCarryIn({ date: TODAY }));

    const task = await taskNamed("blocks");
    expect(task).toMatchObject({ estimateMinutes: 60, actualMinutes: null, blockSize: 40, blockTaps: [], logs: [] });
    expect(blockStates(task).map((b) => [b.minutes, b.locked])).toEqual([[40, true], [30, false], [20, false], [10, false]]);
    expect((await taskNamed("plain")).estimateMinutes).toBe(40);
    // Yesterday keeps its own time.
    expect((await getTrackerDay(YESTERDAY)).day.tasks[0]).toMatchObject({ estimateMinutes: 100, actualMinutes: 40 });

    await ok(updateTrackerTask({ taskId: task.id, patch: { blockSize: 50, blockTaps: [] } }));
    expect(blockStates(await taskNamed("blocks")).map((b) => b.minutes)).toEqual([50, 10]);
  });

  it("looks back 14 days, only for today, and stays away once dismissed", async () => {
    await add("old", {}, shiftDate(TODAY, -15));
    expect((await getTrackerDay(TODAY)).carryIn).toBeNull();
    await add("recent", {}, shiftDate(TODAY, -14));
    expect((await getTrackerDay(TODAY)).carryIn?.carried.map((c) => c.title)).toEqual(["recent"]);
    expect((await getTrackerDay(YESTERDAY)).carryIn).toBeNull();
    await ok(dismissCarryIn({ date: TODAY }));
    expect((await getTrackerDay(TODAY)).carryIn).toBeNull();
  });
});

describe("backlog", () => {
  it("takes an open task and keeps the day it was first planned", async () => {
    await ok(moveTaskToBacklog((await add("new", { estimateMinutes: 30 })).id));
    await ok(moveTaskToBacklog((await add("old", { carriedFrom: "2026-12-01" })).id));
    expect((await getTrackerBacklog()).map((b) => [b.title, b.addedOn])).toEqual([
      ["old", "2026-12-01"],
      ["new", TODAY],
    ]);
    expect(await titles()).toEqual([]);
  });

  it("refuses a task with logged time and a finished one", async () => {
    const logged = await add("logged");
    await ok(setTime(logged.id, 5));
    expect(await refused(moveTaskToBacklog(logged.id))).toMatch(/has logged time/);
    expect(await refused(moveTaskToBacklog((await add("done", { done: true })).id))).toMatch(/Only open tasks/);
    expect(await titles()).toEqual(["logged", "done"]);
  });

  it("hands items to the day or to Tomorrow with their age, once", async () => {
    const { item: a } = await ok(addBacklogItem({ title: "a", estimateMinutes: 25, addedOn: "2026-12-02" }));
    const { item: b } = await ok(addBacklogItem({ title: "b" }));
    expect(await ok(pullBacklogItems({ ids: [a.id], date: TODAY, to: "day" }))).toMatchObject({ added: 1 });
    expect(await ok(pullBacklogItems({ ids: [a.id, b.id], date: TODAY, to: "tomorrow" }))).toMatchObject({ added: 1 });
    const day = await dayOf();
    expect(day.tasks).toMatchObject([{ title: "a", estimateMinutes: 25, carriedFrom: "2026-12-02" }]);
    expect(day.tomorrow).toMatchObject([{ title: "b", carriedFrom: null }]);
    expect(await getTrackerBacklog()).toEqual([]);
  });
});

describe("a new day", () => {
  it("starts with the latest note and the usual hours; a past day gets no hours", async () => {
    await ok(updateTrackerDay({ date: YESTERDAY, patch: { reminder: "keep it simple" } }));
    await ok(updateSettings({ usualHoursOn: true, usualFrom: 600, usualMinutes: 300 }));
    await add("a");
    expect(await dayOf()).toMatchObject({ reminder: "keep it simple", availableFrom: 600, availableMinutes: 300 });
    await add("b", {}, shiftDate(TODAY, -3));
    expect(await dayOf(shiftDate(TODAY, -3))).toMatchObject({ availableFrom: null, availableMinutes: null });
  });

  it("gets the usual hours when they're turned on later, but keeps hours set by hand", async () => {
    await add("a");
    await ok(updateSettings({ usualHoursOn: true, usualFrom: 480 }));
    expect((await dayOf()).availableFrom).toBe(480);
    await ok(updateSettings({ usualFrom: 660 }));
    expect((await dayOf()).availableFrom).toBe(480);
  });

  it("begins at the user's midnight", async () => {
    await add("tuesday", {}, YESTERDAY);
    vi.setSystemTime(new Date("2026-12-16T04:30:00Z"));
    session.timeZone = "America/New_York"; // 23:30 on the 15th
    expect((await getTrackerDay(TODAY)).carryIn).toBeNull();
    vi.setSystemTime(new Date("2026-12-16T05:00:00Z"));
    expect((await getTrackerDay(TODAY)).carryIn?.fromDate).toBe(YESTERDAY);
  });
});

describe("history", () => {
  it("sums each day of the last 13 weeks", async () => {
    await add("too old", { estimateMinutes: 10 }, shiftDate(TODAY, -91));
    const a = await add("a", { estimateMinutes: 60 }, shiftDate(TODAY, -90));
    await ok(completeTrackerTask({ taskId: a.id, minutes: 90 }));
    await add("b", { estimateMinutes: 30 }, shiftDate(TODAY, -90));
    expect(await getTrackerHistory()).toMatchObject([
      { date: shiftDate(TODAY, -90), plannedMinutes: 90, actualMinutes: 90, done: 1, total: 2, estimatedWithActual: 60, actualWithEstimate: 90 },
    ]);
  });
});
