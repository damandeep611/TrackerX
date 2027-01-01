import { describe, expect, it } from "vitest";
import {
  createSandbox,
  deleteSandboxLog,
  getSandboxes,
  getSandboxLogs,
  getSandboxOverview,
  getSandboxShelf,
  logSandboxSession,
  restoreSandboxLog,
  setMilestoneLabel,
} from "@/actions/sandboxActions";
import { ok, refused, TODAY, freshWorld, YESTERDAY } from "../support/world";

freshWorld();

const create = async () => (await ok(createSandbox({ name: "Clock", targetHours: 100 }))).sandbox.id;

describe("sandboxes", () => {
  it("add up their sessions on the list and the page", async () => {
    const sandboxId = await create();
    await ok(logSandboxSession({ sandboxId, minutes: 90, date: TODAY, title: "Dial" }));
    await ok(logSandboxSession({ sandboxId, minutes: 30, date: YESTERDAY }));
    expect((await getSandboxes()).sandboxes).toMatchObject([{ totalMinutes: 120, lastLogged: TODAY }]);
    expect((await getSandboxOverview(sandboxId))?.insights).toMatchObject({ totalMinutes: 120, streak: { current: 2 } });
    expect((await getSandboxShelf())[sandboxId]).toEqual({
      recent: [
        { title: "Dial", minutes: 90, date: TODAY },
        { title: null, minutes: 30, date: YESTERDAY },
      ],
      milestones: [],
      weeklyMinutes: 120,
    });
  });

  it("show their own last four sessions on the shelf, newest first", async () => {
    const [a, b] = [await create(), await create()];
    for (const minutes of [10, 20, 30, 40, 50]) await ok(logSandboxSession({ sandboxId: a, minutes, date: TODAY }));
    await ok(logSandboxSession({ sandboxId: b, minutes: 15, date: YESTERDAY }));
    await ok(setMilestoneLabel({ sandboxId: b, hourMark: 20, label: "MVP" }));
    const shelf = await getSandboxShelf();
    expect(shelf[a].recent).toHaveLength(4);
    expect(shelf[b]).toMatchObject({ recent: [{ minutes: 15 }], milestones: [{ hourMark: 20, label: "MVP" }] });
  });

  it("take 1 to 180 minutes per session", async () => {
    const sandboxId = await create();
    expect(await refused(logSandboxSession({ sandboxId, minutes: 181, date: TODAY }))).toBe("Max 3h per entry");
    await refused(logSandboxSession({ sandboxId, minutes: 0, date: TODAY }));
    await ok(logSandboxSession({ sandboxId, minutes: 180, date: TODAY }));
  });

  it("put a deleted session back where it was", async () => {
    const sandboxId = await create();
    const createdAt = "2026-11-02T09:00:00.000Z";
    const old = { sandboxId, minutes: 45, date: "2026-11-02", title: "Old one", createdAt };
    const { log } = await ok(restoreSandboxLog(old));
    await ok(deleteSandboxLog(log.id));
    expect(await getSandboxLogs(sandboxId)).toEqual([]);
    await ok(restoreSandboxLog({ ...log, sandboxId }));
    expect(await getSandboxLogs(sandboxId)).toMatchObject([{ minutes: 45, date: "2026-11-02", title: "Old one", createdAt }]);
  });

  it("name, rename and clear a milestone", async () => {
    const sandboxId = await create();
    const names = async () => (await getSandboxOverview(sandboxId))?.milestones;
    await ok(setMilestoneLabel({ sandboxId, hourMark: 20, label: "MVP" }));
    await ok(setMilestoneLabel({ sandboxId, hourMark: 20, label: "Launch" }));
    expect(await names()).toEqual([{ hourMark: 20, label: "Launch" }]);
    await ok(setMilestoneLabel({ sandboxId, hourMark: 20, label: " " }));
    expect(await names()).toEqual([]);
    await refused(setMilestoneLabel({ sandboxId, hourMark: 25, label: "Between marks" }));
  });
});
