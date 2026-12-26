"use server";
import { db } from "@/db/drizzle";
import { skillCard } from "@/db/schema/schema";
import { and, eq, getTableColumns, like, sql } from "drizzle-orm";
import { v4 as uuidv4 } from "uuid";
import { z } from "zod";
import { overLimit } from "@/lib/rate-limit";
import { requireUser } from "@/lib/require-user";
import { getTagUses, resolveTags } from "@/lib/skill-tags";
import { skillTime } from "@/lib/skill-time";
import { parseInput, zId, zOptionalText, zSkillTag, zText } from "@/lib/validation";
import { MAX_SKILL_TAGS } from "@/types/skillDashboardTypes";
import { ITEM_ICON_KEYS } from "@/lib/item-icons";

const zColor = z.string().regex(/^#[0-9a-fA-F]{3,8}$/, "Invalid color");
const zIcon = z.enum(ITEM_ICON_KEYS);

const skillCardInput = z.object({
  skillName: zText(100),
  category: zText(60),
  targetHours: z.number().min(1).max(100_000),
  skillColor: zColor,
  icon: zIcon.optional(),
  description: zOptionalText(1000),
  tags: z
    .array(zSkillTag)
    .max(MAX_SKILL_TAGS)
    .refine((t) => new Set(t.map((x) => x.toLowerCase())).size === t.length, "Two tags have the same name")
    .default([]),
});

type Result = { success: true } | { success: false; error: string };

const appearanceInput = z.object({ id: zId, skillColor: zColor, icon: zIcon });

// Generate a slug that is unique among this user's skills.
async function generateSlug(skillName: string, userId: string): Promise<string> {
  const baseSlug =
    skillName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "") || "skill";

  const existingSkills = await db
    .select({ id: skillCard.id })
    .from(skillCard)
    .where(and(eq(skillCard.userId, userId), like(skillCard.slug, `${baseSlug}%`)))
    .limit(1);

  if (existingSkills.length === 0) {
    return baseSlug;
  }

  // If we have existing skills with similar slugs, append a unique identifier
  const uniqueId = uuidv4().split("-")[0]; // Take first part of UUID
  return `${baseSlug}-${uniqueId}`;
}

export async function getSkillCard() {
  const userId = await requireUser();

  // Per-skill minute totals (own logs + linked Today tasks) joined onto the user's skills (PERF-01).
  const time = skillTime(userId);
  const totals = db
    .select({
      skillId: time.skillId,
      minutes: sql<number>`sum(${time.minutes})`.as("total_minutes"),
    })
    .from(time)
    .groupBy(time.skillId)
    .as("totals");

  const [rows, uses] = await Promise.all([
    db
      .select({
        ...getTableColumns(skillCard),
        totalMinutes: sql<number>`coalesce(${totals.minutes}, 0)`.mapWith(Number),
      })
      .from(skillCard)
      .leftJoin(totals, eq(totals.skillId, skillCard.id))
      .where(eq(skillCard.userId, userId))
      .orderBy(skillCard.createdAt),
    getTagUses(userId),
  ]);

  return rows.map(({ totalMinutes, ...skill }) => ({
    ...skill,
    tags: resolveTags(skill.tags, uses.get(skill.id)).map((t) => t.name),
    createdAt: skill.createdAt.toISOString(),
    currentHours: totalMinutes / 60,
  }));
}

//adding skill card
export async function addSkillCard(data: {
  skillName: string;
  category: string;
  targetHours: number;
  skillColor: string;
  icon?: string;
  description?: string;
  tags?: string[];
}): Promise<Result> {
  const userId = await requireUser();
  const busy = await overLimit(userId, "create");
  if (busy) return busy;
  const input = parseInput(skillCardInput, data);

  const slug = await generateSlug(input.skillName, userId);

  await db.insert(skillCard).values({
    skillName: input.skillName,
    category: input.category,
    targetHours: Math.floor(input.targetHours),
    currentHours: "0.00",
    skillColor: input.skillColor,
    icon: input.icon ?? null,
    description: input.description,
    tags: input.tags,
    createdAt: new Date(),
    slug,
    userId,
  });

  return { success: true };
}

export async function deleteSkillCard(id: string): Promise<Result> {
  const userId = await requireUser();
  const busy = await overLimit(userId);
  if (busy) return busy;
  id = parseInput(zId, id);

  // Tasks and time logs are removed by ON DELETE CASCADE (PERF-07).
  await db
    .delete(skillCard)
    .where(and(eq(skillCard.id, id), eq(skillCard.userId, userId)));

  return { success: true };
}

/** Change a skill's icon and color (the badge on its card and page). */
export async function updateSkillAppearance(data: { id: string; skillColor: string; icon: string }): Promise<Result> {
  const userId = await requireUser();
  const busy = await overLimit(userId);
  if (busy) return busy;
  const input = parseInput(appearanceInput, data);

  await db
    .update(skillCard)
    .set({ skillColor: input.skillColor, icon: input.icon })
    .where(and(eq(skillCard.id, input.id), eq(skillCard.userId, userId)));

  return { success: true };
}
