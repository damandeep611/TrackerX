import "server-only";

import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db/drizzle";
import { skillCard, skillTask, trackerDays, trackerTasks } from "@/db/schema/schema";
import { NotFoundError } from "@/lib/ownership";
import type { SkillTagUse } from "@/types/skillDashboardTypes";

/**
 * A skill's tag list. `skillcard.tags` is the list the user set; null means they
 * never edited it, and then it is whatever tags its tasks already use.
 * Internal helpers (not Server Actions): callers pass the verified user id.
 */

/**
 * How many tasks (the skill's own + linked Today tasks) use each tag, most used first, by skill.
 * `tags::text[]`: no migration ever changed the column from its original varchar, so a
 * database built from the migrations still has varchar there (holding array literals).
 */
export async function getTagUses(userId: string, skillId?: string): Promise<Map<string, SkillTagUse[]>> {
  const { rows } = await db.execute<{ skill_id: string; tag: string; n: number }>(sql`
    select u.skill_id, u.tag, count(*)::int as n
    from (
      select ${skillTask.skill_id} as skill_id, t.tag
      from ${skillTask}, unnest(${skillTask.tags}::text[]) as t(tag)
      where ${skillTask.user_id} = ${userId}
      union all
      select ${trackerTasks.skillId}, ${trackerTasks.skillTag}
      from ${trackerTasks}
      inner join ${trackerDays} on ${trackerDays.id} = ${trackerTasks.dayId}
      where ${trackerDays.userId} = ${userId}
        and ${trackerTasks.skillId} is not null
        and ${trackerTasks.skillTag} is not null
    ) as u
    ${skillId ? sql`where u.skill_id = ${skillId}` : sql``}
    group by u.skill_id, u.tag
    order by n desc, u.tag
  `);
  const bySkill = new Map<string, SkillTagUse[]>();
  for (const r of rows) {
    const list = bySkill.get(r.skill_id) ?? [];
    list.push({ name: r.tag, uses: r.n });
    bySkill.set(r.skill_id, list);
  }
  return bySkill;
}

/** The list the user set, or (never set) the tags in use. */
export function resolveTags(stored: string[] | null, uses: SkillTagUse[] = []): SkillTagUse[] {
  if (stored === null) return uses;
  const count = new Map(uses.map((u) => [u.name, u.uses]));
  return stored.map((name) => ({ name, uses: count.get(name) ?? 0 }));
}

/** The skill's tags with their use counts. Throws unless the skill belongs to `userId`. */
export async function getOwnedSkillTags(skillId: string, userId: string): Promise<SkillTagUse[]> {
  const [[skill], uses] = await Promise.all([
    db
      .select({ tags: skillCard.tags })
      .from(skillCard)
      .where(and(eq(skillCard.id, skillId), eq(skillCard.userId, userId)))
      .limit(1),
    getTagUses(userId, skillId),
  ]);
  if (!skill) throw new NotFoundError("Skill");
  return resolveTags(skill.tags, uses.get(skillId));
}

/**
 * A tracker task's link, checked: the skill is the user's and the tag is on its
 * list. No skill means no tag.
 */
export async function resolveSkillLink(
  userId: string,
  skillId: string | null | undefined,
  skillTag: string | null | undefined
): Promise<{ skillId: string | null; skillTag: string | null }> {
  if (!skillId) return { skillId: null, skillTag: null };
  const tags = await getOwnedSkillTags(skillId, userId);
  if (skillTag && !tags.some((t) => t.name === skillTag)) throw new NotFoundError("Tag");
  return { skillId, skillTag: skillTag ?? null };
}
