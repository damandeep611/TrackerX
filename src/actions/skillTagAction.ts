"use server";

import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/drizzle";
import { skillCard, skillTask, trackerBacklog, trackerTasks, trackerTomorrow } from "@/db/schema/schema";
import { overLimit } from "@/lib/rate-limit";
import { requireUser } from "@/lib/require-user";
import { getOwnedSkillTags } from "@/lib/skill-tags";
import { parseInput, zId, zSkillTag } from "@/lib/validation";
import { MAX_SKILL_TAGS, type SkillTagUse } from "@/types/skillDashboardTypes";

/** The skill's tag list, each with how many tasks use it. */
export async function getSkillTags(skillId: string): Promise<SkillTagUse[]> {
  const userId = await requireUser();
  return getOwnedSkillTags(parseInput(zId, skillId), userId);
}

const saveInput = z.object({
  skillId: zId,
  /** The new list in order. `from` = the old tags this one replaces (rename, or several merged into one). */
  tags: z
    .array(z.object({ name: zSkillTag, from: z.array(zSkillTag).max(200) }))
    .refine((t) => t.length <= MAX_SKILL_TAGS, `A skill can have up to ${MAX_SKILL_TAGS} tags`)
    .refine((t) => new Set(t.map((x) => x.name.toLowerCase())).size === t.length, "Two tags have the same name"),
});

/**
 * Replaces the skill's tag list. Renames and merges follow through to every task
 * that uses the tag (here, on Today, Tomorrow lists and the backlog); a tag left
 * out comes off its tasks. Logged time is never touched.
 */
export async function saveSkillTags(
  input: z.input<typeof saveInput>
): Promise<{ success: true } | { success: false; error: string }> {
  const userId = await requireUser();
  const busy = await overLimit(userId);
  if (busy) return busy;
  const parsed = saveInput.safeParse(input);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };
  const { skillId, tags } = parsed.data;

  // Old name → new name. Tags missing from the map were removed.
  const map = JSON.stringify(Object.fromEntries(tags.flatMap((t) => t.from.map((old) => [old, t.name]))));

  return db.transaction(async (tx) => {
    const [skill] = await tx
      .update(skillCard)
      .set({ tags: tags.map((t) => t.name) })
      .where(and(eq(skillCard.id, skillId), eq(skillCard.userId, userId)))
      .returning({ id: skillCard.id });
    if (!skill) return { success: false as const, error: "Skill not found" };

    // Map each task's tags in place: keeps their order, and two merged into one appear once.
    await tx
      .update(skillTask)
      .set({
        tags: sql`coalesce((
          select array_agg(m.name order by m.ord) from (
            select r.value as name, min(t.ord) as ord
            from unnest(${skillTask.tags}::text[]) with ordinality as t(tag, ord)
            inner join jsonb_each_text(${map}::jsonb) as r(key, value) on r.key = t.tag
            group by r.value
          ) as m
        ), '{}'::text[])`,
      })
      .where(and(eq(skillTask.skill_id, skillId), eq(skillTask.user_id, userId), sql`cardinality(${skillTask.tags}::text[]) > 0`));

    // Only the owner can link to this skill, so these rows are all theirs.
    for (const table of [trackerTasks, trackerTomorrow, trackerBacklog]) {
      await tx
        .update(table)
        .set({ skillTag: sql`${map}::jsonb ->> ${table.skillTag}` })
        .where(and(eq(table.skillId, skillId), sql`${table.skillTag} is not null`));
    }
    return { success: true as const };
  });
}
