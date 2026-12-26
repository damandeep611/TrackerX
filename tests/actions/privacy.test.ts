import { getTableName, is, sql } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";
import { beforeEach, describe, expect, it } from "vitest";
import * as dashboard from "@/actions/dashboardInsightsAction";
import * as sandbox from "@/actions/sandboxActions";
import * as settings from "@/actions/settingsActions";
import * as skillCards from "@/actions/skillCardAction";
import * as skillInsights from "@/actions/skillInsightsAction";
import * as skillTags from "@/actions/skillTagAction";
import * as skillTasks from "@/actions/skillTaskAction";
import * as timeLogs from "@/actions/timeLogAction";
import * as tracker from "@/actions/trackerActions";
import * as t from "@/db/schema/schema";
import { LIMITS } from "@/lib/rate-limit";
import { signIn, signOut } from "../support/session";
import { ALICE, BOB, db, tick, TODAY, freshWorld, YESTERDAY } from "../support/world";

/**
 * User B can't see or touch user A's data through any Server Action.
 *
 * Every action is called with Alice's ids, first by Bob, then by Alice. For Bob
 * nothing of hers may come back or change; for Alice the same call must work,
 * which proves Bob was stopped by the owner check and not by a bad input.
 *
 * The same calls check that signed-out visitors are turned away, and that every
 * action that changes something stops at the rate limit (reads don't count).
 *
 * ADDED A SERVER ACTION? Add it to `calls` below, or the first test fails.
 */
freshWorld();

const actions = { ...dashboard, ...sandbox, ...settings, ...skillCards, ...skillInsights, ...skillTags, ...skillTasks, ...timeLogs, ...tracker };

/** One row of everything for Alice; every text of hers starts with "alice". */
async function seedAlice() {
  const one = async <T>(rows: Promise<T[]>) => (await rows)[0];
  const at = new Date(`${TODAY}T00:00:00Z`);
  const skill = await one(
    db.insert(t.skillCard).values({
      userId: ALICE, skillName: "alice skill", category: "alice category", targetHours: 100, skillColor: "#112233", slug: "alice-skill", tags: ["alice-tag"],
    }).returning()
  );
  const link = { skillId: skill.id, skillTag: "alice-tag" };
  const skillTask = await one(
    db.insert(t.skillTask).values({ user_id: ALICE, skill_id: skill.id, title: "alice skill task", tags: ["alice-tag"] }).returning()
  );
  const timeLog = await one(
    db.insert(t.timeLog).values({ user_id: ALICE, skill_id: skill.id, task_id: skillTask.id, minutes: 33, logged_date: at }).returning()
  );
  const box = await one(db.insert(t.sandboxes).values({ userId: ALICE, name: "alice sandbox", targetHours: 50 }).returning());
  const boxLog = await one(
    db.insert(t.sandboxLogs).values({ sandboxId: box.id, title: "alice session", minutes: 44, loggedDate: at }).returning()
  );
  await db.insert(t.sandboxMilestones).values({ sandboxId: box.id, hourMark: 20, label: "alice milestone" });
  await db.insert(t.userSettings).values({ userId: ALICE, accent: "rose" });
  const yesterday = await one(db.insert(t.trackerDays).values({ userId: ALICE, date: YESTERDAY }).returning());
  await db.insert(t.trackerTasks).values({ dayId: yesterday.id, position: 0, title: "alice carried" });
  const day = await one(db.insert(t.trackerDays).values({ userId: ALICE, date: TODAY, reminder: "alice note" }).returning());
  const [task, second] = await db
    .insert(t.trackerTasks)
    .values([
      { dayId: day.id, position: 0, title: "alice task", ...link },
      { dayId: day.id, position: 1, title: "alice second task", actualMinutes: 10, ...link },
    ])
    .returning();
  await db.insert(t.trackerTaskLogs).values({ taskId: second.id, minutes: 10 });
  const tomorrow = await one(db.insert(t.trackerTomorrow).values({ dayId: day.id, position: 0, title: "alice tomorrow" }).returning());
  const backlog = await one(db.insert(t.trackerBacklog).values({ userId: ALICE, title: "alice backlog", addedOn: YESTERDAY }).returning());
  return {
    skill: skill.id, skillTask: skillTask.id, timeLog: timeLog.id, box: box.id, boxLog: boxLog.id,
    task: task.id, second: second.id, tomorrow: tomorrow.id, backlog: backlog.id,
  };
}
type Ids = Awaited<ReturnType<typeof seedAlice>>;

const calls: Record<keyof typeof actions, (a: Ids) => Promise<unknown>> = {
  getDashboardInsights: () => dashboard.getDashboardInsights(),

  getSandboxes: () => sandbox.getSandboxes(),
  getSandboxRulers: () => sandbox.getSandboxRulers(),
  createSandbox: () => sandbox.createSandbox({ name: "new", targetHours: 10 }),
  deleteSandbox: (a) => sandbox.deleteSandbox(a.box),
  setSandboxIcon: (a) => sandbox.setSandboxIcon({ sandboxId: a.box, icon: "code" }),
  getSandboxOverview: (a) => sandbox.getSandboxOverview(a.box),
  getSandboxLogs: (a) => sandbox.getSandboxLogs(a.box),
  logSandboxSession: (a) => sandbox.logSandboxSession({ sandboxId: a.box, minutes: 5, date: TODAY }),
  restoreSandboxLog: (a) =>
    sandbox.restoreSandboxLog({ sandboxId: a.box, minutes: 5, date: TODAY, createdAt: "2026-12-16T09:00:00.000Z" }),
  deleteSandboxLog: (a) => sandbox.deleteSandboxLog(a.boxLog),
  setMilestoneLabel: (a) => sandbox.setMilestoneLabel({ sandboxId: a.box, hourMark: 20, label: "changed" }),

  getSettings: () => settings.getSettings(),
  updateSettings: () => settings.updateSettings({ accent: "blue" }),

  getSkillCard: () => skillCards.getSkillCard(),
  addSkillCard: () => skillCards.addSkillCard({ skillName: "new", category: "x", targetHours: 10, skillColor: "#445566" }),
  deleteSkillCard: (a) => skillCards.deleteSkillCard(a.skill),
  updateSkillAppearance: (a) => skillCards.updateSkillAppearance({ id: a.skill, skillColor: "#445566", icon: "code" }),
  getSkillInsights: (a) => skillInsights.getSkillInsights(a.skill),
  getSkillSessions: (a) => skillInsights.getSkillSessions(a.skill),
  getSkillLinkedTime: (a) => skillInsights.getSkillLinkedTime(a.skill),
  getSkillTags: (a) => skillTags.getSkillTags(a.skill),
  saveSkillTags: (a) => skillTags.saveSkillTags({ skillId: a.skill, tags: [{ name: "changed", from: ["alice-tag"] }] }),
  getSkillTasks: (a) => skillTasks.getSkillTasks(a.skill),
  addSkillTask: (a) => skillTasks.addSkillTask({ skillId: a.skill, title: "new" }),
  updateSkillTask: (a) => skillTasks.updateSkillTask(a.skillTask, a.skill, { title: "changed" }),
  deleteSkillTask: (a) => skillTasks.deleteSkillTask(a.skillTask, a.skill),
  createTimeLog: (a) => timeLogs.createTimeLog({ task_id: a.skillTask, skill_id: a.skill, minutes: 5, logged_date: TODAY }),
  deleteTimeLog: (a) => timeLogs.deleteTimeLog(a.timeLog),

  getTrackerDay: () => tracker.getTrackerDay(TODAY),
  getTrackerHistory: () => tracker.getTrackerHistory(),
  updateTrackerDay: () => tracker.updateTrackerDay({ date: TODAY, patch: { learned: "changed" } }),
  addTrackerTask: (a) => tracker.addTrackerTask({ date: TODAY, title: "new", skillId: a.skill, skillTag: "alice-tag" }),
  setCurrentTask: (a) => tracker.setCurrentTask({ date: TODAY, taskId: a.task }),
  updateTrackerTask: (a) => tracker.updateTrackerTask({ taskId: a.task, patch: { title: "changed", actualMinutes: 5 } }),
  completeTrackerTask: (a) => tracker.completeTrackerTask({ taskId: a.task, minutes: 5 }),
  deleteTrackerTask: (a) => tracker.deleteTrackerTask(a.task),
  reorderTrackerTasks: (a) => tracker.reorderTrackerTasks({ date: TODAY, orderedIds: [a.second, a.task] }),
  addTomorrowItem: () => tracker.addTomorrowItem({ date: TODAY, title: "new" }),
  updateTomorrowItem: (a) => tracker.updateTomorrowItem({ id: a.tomorrow, patch: { title: "changed" } }),
  removeTomorrowItem: (a) => tracker.removeTomorrowItem(a.tomorrow),
  importCarryIn: () => tracker.importCarryIn({ date: TODAY }),
  dismissCarryIn: () => tracker.dismissCarryIn({ date: TODAY }),
  closeTrackerDay: () => tracker.closeTrackerDay({ date: TODAY }),
  reopenTrackerDay: () => tracker.reopenTrackerDay({ date: TODAY }),
  getTrackerBacklog: () => tracker.getTrackerBacklog(),
  addBacklogItem: (a) => tracker.addBacklogItem({ title: "new", skillId: a.skill }),
  updateBacklogItem: (a) => tracker.updateBacklogItem({ id: a.backlog, patch: { title: "changed" } }),
  removeBacklogItem: (a) => tracker.removeBacklogItem(a.backlog),
  pullBacklogItems: (a) => tracker.pullBacklogItems({ ids: [a.backlog], date: TODAY, to: "day" }),
  moveTaskToBacklog: (a) => tracker.moveTaskToBacklog(a.task),
};
const names = Object.keys(calls) as (keyof typeof calls)[];
const isRead = (name: string) => name.startsWith("get");

/** How each table's rows belong to a user. */
const byUser = sql.raw("user_id");
const inDays = sql.raw("(select day.user_id from tracker_days day where day.id = r.day_id)");
const inBox = sql.raw("(select box.user_id from sandboxes box where box.id = r.sandbox_id)");
const owners = {
  skillcard: byUser,
  skillTask: byUser,
  timelog: byUser,
  user_settings: byUser,
  sandboxes: byUser,
  sandbox_logs: inBox,
  sandbox_milestones: inBox,
  tracker_days: byUser,
  tracker_backlog: byUser,
  tracker_tasks: inDays,
  tracker_tomorrow: inDays,
  tracker_task_logs: sql.raw(
    "(select day.user_id from tracker_days day inner join tracker_tasks task on task.day_id = day.id where task.id = r.task_id)"
  ),
};

/** Everything a user has, as text. */
async function dataOf(userId: string) {
  const out: string[] = [];
  for (const [table, owner] of Object.entries(owners)) {
    const { rows } = await db.execute<{ row: string }>(
      sql`select to_jsonb(r)::text as "row" from ${sql.identifier(table)} r where ${owner} = ${userId} order by 1`
    );
    out.push(...rows.map((r) => `${table} ${r.row}`));
  }
  return out;
}

/** What the caller gets back; a throw counts as its message. */
const answer = async (call: Promise<unknown>) =>
  JSON.stringify(await call.catch((e: Error) => ({ threw: e.message }))) ?? "nothing";

let ids: Ids;
beforeEach(async () => {
  ids = await seedAlice();
});

describe("the list above", () => {
  it("has every Server Action", () => {
    expect([...names].sort()).toEqual(Object.keys(actions).sort());
  });

  it("covers every table with user data", () => {
    const tables = Object.values(t).flatMap((x) => (is(x, PgTable) ? [getTableName(x)] : []));
    expect([...Object.keys(owners), "rate_limits"].sort()).toEqual(tables.sort());
  });
});

describe("someone else's data", () => {
  it.each(names)("%s", async (name) => {
    const before = await dataOf(ALICE);
    signIn(BOB);
    const seen = await answer(calls[name](ids));
    expect(await dataOf(ALICE)).toEqual(before);
    for (const text of [seen, ...(await dataOf(BOB))]) {
      expect(text).not.toContain("alice");
      for (const id of Object.values(ids)) expect(text).not.toContain(id);
    }

    signIn(ALICE);
    tick();
    const own = await answer(calls[name](ids));
    expect(own).not.toContain('"threw"');
    expect(own).not.toContain('"success":false');
    if (isRead(name)) expect(own).not.toBe(seen);
    else expect(await dataOf(ALICE)).not.toEqual(before);
  });

  it("can't be linked to your own tasks", async () => {
    signIn(BOB);
    const { task } = (await tracker.addTrackerTask({ date: TODAY, title: "mine" })) as { task: { id: string } };
    const { item } = (await tracker.addBacklogItem({ title: "mine" })) as { item: { id: string } };
    const link = { skillId: ids.skill, skillTag: null };
    expect(await tracker.updateTrackerTask({ taskId: task.id, patch: link })).toEqual({ success: false, error: "Skill not found" });
    expect(await tracker.updateBacklogItem({ id: item.id, patch: link })).toEqual({ success: false, error: "Skill not found" });
  });
});

describe("over the limit", () => {
  it.each(names)("%s", async (name) => {
    const resetAt = new Date(Date.now() + 20_000);
    await db.insert(t.rateLimits).values({ key: `change:${ALICE}`, count: LIMITS.change.max, resetAt });
    const before = await dataOf(ALICE);
    const result = await answer(calls[name](ids));
    if (isRead(name)) expect(result).not.toContain("Too many");
    else expect(JSON.parse(result)).toEqual({ success: false, error: "Too many changes at once. Try again in 20 seconds." });
    expect(await dataOf(ALICE)).toEqual(before);
  });
});

describe("signed out", () => {
  it.each(names)("%s refuses", async (name) => {
    const before = await dataOf(ALICE);
    signOut();
    await expect(calls[name](ids)).rejects.toThrow("Not authenticated");
    expect(await dataOf(ALICE)).toEqual(before);
  });
});
