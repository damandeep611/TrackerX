/** Shared shapes passed between Server Actions and client components. */

export const TASK_STATUSES = ["todo", "in_progress", "done"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

/** Most tags a skill's list can hold, and most of them on one task. */
export const MAX_SKILL_TAGS = 10;
export const MAX_TASK_TAGS = 5;
export const MAX_TAG_LENGTH = 50;

/** One of a skill's tags and how many tasks use it. */
export interface SkillTagUse {
  name: string;
  uses: number;
}

/** Time from Today tasks linked to the skill, summed per title and tag. */
export interface SkillLinkedTime {
  title: string;
  tag: string | null;
  minutes: number;
}

/** A task on a skill, with the time logged against it. */
export interface SkillTask {
  id: string;
  skill_id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  tags: string[];
  createdAt: string; // ISO
  updatedAt: string; // ISO
  /** Total minutes logged on this task. */
  minutes: number;
}

/** One time entry on the skill page's Sessions tab. */
export interface SkillSession {
  id: string;
  minutes: number;
  /** The user's local date, "YYYY-MM-DD". */
  date: string;
  taskTitle: string;
  /** "today" = logged on a Today task linked to the skill (one entry per task per day). */
  source: "skill" | "today";
}

/** The latest sessions (up to 200) and the all-time count and minutes. */
export interface SkillSessions {
  sessions: SkillSession[];
  count: number;
  minutes: number;
}

export type NewSkillTask = {
  skillId: string;
  title: string;
  description?: string | null;
  tags?: string[];
  status?: TaskStatus;
};

export type SkillTaskPatch = Partial<Pick<SkillTask, "title" | "description" | "tags" | "status">>;

export type NewTimeLog = {
  task_id: string;
  skill_id: string;
  minutes: number;
  /** The user's local calendar date, "YYYY-MM-DD". */
  logged_date: string;
};

/** Longest single time entry, in minutes (owner decision: 3h cap). */
export const MAX_ENTRY_MINUTES = 180;
