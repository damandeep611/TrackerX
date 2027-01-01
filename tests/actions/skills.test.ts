import { describe, expect, it } from "vitest";
import { getDashboardInsights } from "@/actions/dashboardInsightsAction";
import { addSkillCard, deleteSkillCard, getSkillCard } from "@/actions/skillCardAction";
import { getSkillInsights, getSkillLinkedTime, getSkillSessions } from "@/actions/skillInsightsAction";
import { getSkillTags, saveSkillTags } from "@/actions/skillTagAction";
import { addSkillTask, deleteSkillTask, getSkillTasks, updateSkillTask } from "@/actions/skillTaskAction";
import { createTimeLog, deleteTimeLog } from "@/actions/timeLogAction";
import { addBacklogItem, addTrackerTask, getTrackerBacklog, updateTrackerTask } from "@/actions/trackerActions";
import { ok, refused, taskNamed, TODAY, freshWorld, YESTERDAY } from "../support/world";
import { shiftDate } from "@/lib/tracker";

freshWorld();

const addSkill = async (skillName = "Piano", tags: string[] = []) => {
  await ok(addSkillCard({ skillName, category: "Music", targetHours: 100, skillColor: "#22aa66", tags }));
  return (await getSkillCard()).at(-1)!;
};
const addTask = async (skillId: string, title = "Scales", tags: string[] = []) =>
  (await ok(addSkillTask({ skillId, title, tags }))).task;
const log = (skillId: string, taskId: string, minutes: number, logged_date = TODAY) =>
  createTimeLog({ skill_id: skillId, task_id: taskId, minutes, logged_date });

/** The skill's total in every place that shows one. */
async function totals(skillId: string) {
  const [cards, insights, sessions, dashboard] = await Promise.all([
    getSkillCard(),
    getSkillInsights(skillId),
    getSkillSessions(skillId),
    getDashboardInsights(),
  ]);
  return {
    card: Math.round(cards.find((s) => s.id === skillId)!.currentHours * 60),
    page: insights.totalMinutes,
    sessions: sessions.minutes,
    overview: Object.values(dashboard.skills[skillId]?.days ?? {}).reduce((a, b) => a + b, 0),
  };
}
const everywhere = (n: number) => ({ card: n, page: n, sessions: n, overview: n });

describe("a skill's hours", () => {
  it("count its own logs and linked Today time once, the same everywhere", async () => {
    const skill = await addSkill();
    const other = await addSkill("Guitar");
    const task = await addTask(skill.id);
    await ok(log(skill.id, task.id, 60));
    await ok(log(skill.id, task.id, 15, YESTERDAY));
    const { task: linked } = await ok(addTrackerTask({ date: TODAY, title: "Practice", skillId: skill.id }));
    await ok(addTrackerTask({ date: TODAY, title: "Unrelated", actualMinutes: 200 }));
    expect(await totals(skill.id)).toEqual(everywhere(75));

    await ok(updateTrackerTask({ taskId: linked.id, patch: { actualMinutes: 20 } }));
    await ok(updateTrackerTask({ taskId: linked.id, patch: { actualMinutes: 50 } }));
    expect(await totals(skill.id)).toEqual(everywhere(125));
    // Two entries on one linked task are one session.
    expect((await getSkillSessions(skill.id)).count).toBe(3);
    expect(await getSkillLinkedTime(skill.id)).toEqual([{ title: "Practice", tag: null, minutes: 50 }]);

    await ok(updateTrackerTask({ taskId: linked.id, patch: { skillId: other.id } }));
    expect(await totals(skill.id)).toEqual(everywhere(75));
    expect(await totals(other.id)).toEqual(everywhere(50));
  });

  it("drop when a log or a task goes", async () => {
    const skill = await addSkill();
    const [a, b] = [await addTask(skill.id, "a"), await addTask(skill.id, "b")];
    const { id } = await ok(log(skill.id, a.id, 30));
    await ok(log(skill.id, b.id, 45));
    await ok(deleteTimeLog(id));
    expect(await totals(skill.id)).toEqual(everywhere(45));
    await ok(deleteSkillTask(b.id, skill.id));
    expect(await totals(skill.id)).toEqual(everywhere(0));
  });

  it("deleting the skill keeps the day's task and its time", async () => {
    const skill = await addSkill();
    await ok(addTrackerTask({ date: TODAY, title: "Practice", skillId: skill.id, actualMinutes: 25 }));
    await deleteSkillCard(skill.id);
    expect(await taskNamed("Practice")).toMatchObject({ actualMinutes: 25, skillId: null });
  });
});

describe("the forecast's weeks", () => {
  it("hold every minute, by task, linked and older time included", async () => {
    const skill = await addSkill("Piano", ["scales"]);
    const task = await addTask(skill.id, "Scales", ["scales"]);
    await ok(log(skill.id, task.id, 60));
    await ok(log(skill.id, task.id, 15, shiftDate(TODAY, 1))); // "tomorrow" in another time zone
    const linked = (date: string, actualMinutes: number) =>
      ok(addTrackerTask({ date, title: "Practice", skillId: skill.id, skillTag: "scales", actualMinutes }));
    await linked(shiftDate(TODAY, -7), 30);
    await linked(shiftDate(TODAY, -90), 20);
    await linked(shiftDate(TODAY, -91), 40);

    const { weeks, parts, totalMinutes, pace } = await getSkillInsights(skill.id);
    expect(weeks).toHaveLength(13);
    expect(weeks.at(-1)).toEqual({ start: "2026-12-10", end: TODAY, minutes: 75 });
    expect([weeks[0].minutes, weeks[11].minutes]).toEqual([20, 30]);
    expect(totalMinutes).toBe(165);
    const practice = parts.find((p) => p.title === "Practice")!;
    expect(practice).toMatchObject({ tags: ["scales"], before: 40 });
    expect([practice.weeks[0], practice.weeks[11]]).toEqual([20, 30]);
    expect(parts.reduce((s, p) => s + p.before + p.weeks.reduce((a, b) => a + b, 0), 0)).toBe(165);
    expect(pace).toEqual({ weeklyMinutes: (105 / 8) * 7, runDays: 8 });
    // The Overview dates the same pace, from the same days.
    expect((await getDashboardInsights()).skills[skill.id]).toEqual({
      days: { [TODAY]: 75, [shiftDate(TODAY, -7)]: 30, [shiftDate(TODAY, -90)]: 20 },
      lastLogged: shiftDate(TODAY, 1),
      pace,
    });
  });
});

describe("logging time on a skill task", () => {
  it("takes 1 to 180 minutes, on a day around now", async () => {
    const skill = await addSkill();
    const task = await addTask(skill.id);
    await ok(log(skill.id, task.id, 1));
    await ok(log(skill.id, task.id, 180));
    await refused(log(skill.id, task.id, 0));
    expect(await refused(log(skill.id, task.id, 181))).toBe("Max 3h per entry");
    await refused(log(skill.id, task.id, 1.5));
    await refused(log(skill.id, task.id, 10, "2026-12-10"));
    expect((await getSkillTasks(skill.id))[0].minutes).toBe(181);
  });

  it("needs the task to be on that skill", async () => {
    const [a, b] = [await addSkill("a"), await addSkill("b")];
    const task = await addTask(a.id);
    expect(await refused(log(b.id, task.id, 10))).toBe("Task not found");
  });
});

describe("skills", () => {
  it("with the same name get their own address", async () => {
    const [a, b] = [await addSkill("Deep Work!"), await addSkill("Deep Work!")];
    expect(a.slug).toBe("deep-work");
    expect(b.slug).toMatch(/^deep-work-.+/);
  });
});

describe("tags", () => {
  it("rename, merge and remove reach every task that uses them", async () => {
    const skill = await addSkill("Piano", ["scales", "arpeggios", "theory", "old"]);
    const task = await addTask(skill.id, "Warm up", ["arpeggios", "scales", "old"]);
    const link = { skillId: skill.id };
    await ok(addTrackerTask({ date: TODAY, title: "On today", ...link, skillTag: "theory" }));
    await ok(addBacklogItem({ title: "Later", ...link, skillTag: "old" }));

    await ok(
      saveSkillTags({
        skillId: skill.id,
        tags: [
          { name: "technique", from: ["scales", "arpeggios"] },
          { name: "music theory", from: ["theory"] },
        ],
      })
    );
    expect(await getSkillTags(skill.id)).toEqual([
      { name: "technique", uses: 1 },
      { name: "music theory", uses: 1 },
    ]);
    expect((await getSkillTasks(skill.id)).find((t) => t.id === task.id)?.tags).toEqual(["technique"]);
    expect((await taskNamed("On today")).skillTag).toBe("music theory");
    expect(await getTrackerBacklog()).toMatchObject([{ skillId: skill.id, skillTag: null }]);
  });

  it("must be on the skill's list", async () => {
    const skill = await addSkill("Piano", ["scales"]);
    await refused(addSkillTask({ skillId: skill.id, title: "x", tags: ["nope"] }));
    const task = await addTask(skill.id, "y", ["scales"]);
    await refused(updateSkillTask(task.id, skill.id, { tags: ["nope"] }));
    expect(await refused(addTrackerTask({ date: TODAY, title: "z", skillId: skill.id, skillTag: "nope" }))).toBe("Tag not found");
  });

  it("can't repeat or pass 10", async () => {
    const skill = await addSkill();
    const tags = (names: string[]) => saveSkillTags({ skillId: skill.id, tags: names.map((name) => ({ name, from: [] })) });
    expect(await refused(tags(["a", "A"]))).toBe("Two tags have the same name");
    expect(await refused(tags(Array.from({ length: 11 }, (_, i) => `t${i}`)))).toMatch(/up to 10 tags/);
  });
});
