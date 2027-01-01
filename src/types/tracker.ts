/**
 * Daily schedule tracker (/dashboard/tracker). One `TrackerDay` per user per
 * local calendar date ("YYYY-MM-DD"). Durations are whole minutes.
 */

/** Longest estimate / actual time for one task (12h). Not the 3h log cap. */
export const MAX_TRACKER_TASK_MINUTES = 12 * 60;
/** Longest task title: about 100 words. Long titles wrap in the list. */
export const MAX_TRACKER_TITLE_LENGTH = 600;
/** "Break into blocks": 40/10, 50/10, 90/10. Each is a ladder that drops by 10 (50 → 50·40·30·20·10). */
export const BLOCK_PRESETS = [40, 50, 90] as const;
/** Longest "available time" for a day. */
export const MAX_AVAILABLE_MINUTES = 16 * 60;

/**
 * One piece of time added to a task, stamped when it was entered. The dial
 * draws it ending at `loggedAt`. Sums to at most `actualMinutes`; any rest
 * (tasks from before logs existed) is drawn packed from the window start.
 */
export interface TrackerTimeLog {
  minutes: number;
  /** ISO timestamp of when the time was entered. */
  loggedAt: string;
  /** Added by the done panel; unticking the task removes it again. */
  fromDone: boolean;
}

/** A block ticked by tapping its chip (or, with 0 minutes, one tapped off and held open). */
export interface BlockTap {
  /** Index in the task's block ladder. */
  block: number;
  /** What the tap logged: less than the block when part of it was already filled. Undoing takes this back. */
  minutes: number;
}

/** Time a carried task's block already had when it came to this day. */
export interface EarlierBlock {
  /** Index in the task's block ladder. */
  block: number;
  minutes: number;
}

export interface TrackerTask {
  id: string;
  title: string;
  estimateMinutes: number | null;
  /** Entered by hand at any time; null = not filled in yet. */
  actualMinutes: number | null;
  done: boolean;
  /** Unfinished task that should move to the next day (End of day → Carry over). */
  carry: boolean;
  /** Day this task was first planned, if it was carried over (kept across repeated carry-overs). */
  carriedFrom: string | null;
  /** "Break into blocks" preset (first block, in minutes: one of `BLOCK_PRESETS`); null = none. */
  blockSize: number | null;
  /** Blocks ticked by tapping, oldest tap first (see `blockStates`). */
  blockTaps: BlockTap[];
  /** Blocks (or parts of them) filled on earlier days. Not in `actualMinutes` or the estimate, which are this day's. */
  earlierBlocks: EarlierBlock[];
  /** Skill this task's logged time counts toward; null = none. */
  skillId: string | null;
  /** One of that skill's tags. */
  skillTag: string | null;
  /** Oldest first. */
  logs: TrackerTimeLog[];
}

/** A line in End of day → Tomorrow. Becomes a task when the next day imports it. */
export interface TomorrowItem {
  id: string;
  title: string;
  estimateMinutes: number | null;
  /** Moved here by "Close the day": the day the task was first planned. */
  carriedFrom: string | null;
  /** Moved here by "Close the day": the unfinished task it came from. */
  sourceTaskId: string | null;
  /** The task's skill link, kept for the next day. */
  skillId: string | null;
  skillTag: string | null;
}

export interface TrackerDay {
  date: string;
  /** Rough estimate set in the morning; null until set. Not a limit. */
  availableMinutes: number | null;
  /** Start of the available window, minutes after local midnight (0–1439). Null = not set. */
  availableFrom: number | null;
  /** The task in "Now". Null = nothing in progress. */
  currentTaskId: string | null;
  /** The note to self at the top ("You are probably overcomplicating it…"). */
  reminder: string | null;
  /** End of day → "One thing I learned". */
  learned: string | null;
  /** When "Close the day" ran (ISO); null = open. A closed day's tasks are read-only. */
  closedAt: string | null;
  tasks: TrackerTask[];
  tomorrow: TomorrowItem[];
}

/** What the previous day left for this one (shown as the import banner). */
export interface TrackerCarryIn {
  fromDate: string;
  carried: TrackerTask[];
  planned: TomorrowItem[];
}

/** What getTrackerDay returns. */
export interface TrackerDayData {
  day: TrackerDay;
  carryIn: TrackerCarryIn | null;
}

/** Days summarised by getTrackerHistory: 13 weeks (the Overview heatmap and History). */
export const TRACKER_HISTORY_DAYS = 91;
export const MAX_TASKS_PER_DAY = 100;
export const MAX_TOMORROW_ITEMS = 50;
export const MAX_BACKLOG_ITEMS = 200;

/** One row of the History tab. */
export interface TrackerDaySummary {
  date: string;
  availableMinutes: number | null;
  availableFrom: number | null;
  plannedMinutes: number;
  actualMinutes: number;
  done: number;
  total: number;
  /** Sum of estimates / actuals over tasks that have both (for estimate accuracy). */
  estimatedWithActual: number;
  actualWithEstimate: number;
  carriedOut: number;
  learned: string | null;
  /** The first few task titles, in order. */
  titles: string[];
  /** Every task with its time logs, in order (History draws each day's bar from these). */
  tasks: TrackerHistoryTask[];
}

/** A task as History shows it. */
export type TrackerHistoryTask = Pick<TrackerTask, "title" | "estimateMinutes" | "actualMinutes" | "done" | "logs" | "skillId">;

export type TrackerTaskPatch = Partial<
  Pick<TrackerTask, "title" | "estimateMinutes" | "actualMinutes" | "done" | "carry" | "blockSize" | "blockTaps" | "skillId" | "skillTag">
>;

export type TrackerDayPatch = Partial<
  Pick<TrackerDay, "availableMinutes" | "availableFrom" | "reminder" | "learned">
>;

export type TomorrowPatch = Partial<Pick<TomorrowItem, "title" | "estimateMinutes">>;

/** A task's link to a skill, and optionally one of its tags. Always changed together. */
export type SkillLink = Pick<TrackerTask, "skillId" | "skillTag">;

/** A skill as the link picker and the task chips show it. */
export interface SkillOption {
  id: string;
  name: string;
  slug: string;
  category: string;
  color: string;
  icon: string | null;
  tags: string[];
}

/** A task with no day yet (the backlog). */
export interface BacklogItem {
  id: string;
  title: string;
  estimateMinutes: number | null;
  /** When it was first planned ("YYYY-MM-DD"); the age chip counts from here. */
  addedOn: string;
  /** Skill this task's logged time counts toward; null = none. */
  skillId: string | null;
  /** One of that skill's tags. */
  skillTag: string | null;
}

export type BacklogPatch = Partial<Pick<BacklogItem, "title" | "estimateMinutes" | "skillId" | "skillTag">>;

/** The backlog's changes; `pull` moves items into the open day or its Tomorrow list. */
export interface TrackerBacklogActions {
  add: (input: { title: string; estimateMinutes: number | null }) => void;
  update: (id: string, patch: BacklogPatch) => void;
  remove: (id: string) => void;
  pull: (ids: string[], to: "day" | "tomorrow") => void;
}

/**
 * Everything the Today view can change. The design preview implements it with
 * local state; the real page implements it with React Query mutations.
 */
export interface TrackerDayActions {
  updateDay: (patch: TrackerDayPatch) => void;
  addTask: (input: { title: string; estimateMinutes: number | null } & Partial<SkillLink>) => void;
  updateTask: (id: string, patch: TrackerTaskPatch) => void;
  /** Done panel: log `minutes` now (0 = none) and mark the task done. */
  completeTask: (id: string, minutes: number) => void;
  deleteTask: (id: string) => void;
  reorderTasks: (orderedIds: string[]) => void;
  setCurrent: (taskId: string | null) => void;
  addTomorrow: (input: { title: string; estimateMinutes: number | null }) => void;
  updateTomorrow: (id: string, patch: TomorrowPatch) => void;
  removeTomorrow: (id: string) => void;
  importCarryIn: () => void;
  dismissCarryIn: () => void;
  /** Moves the ticked unfinished tasks to the Tomorrow list and locks the day's tasks. */
  closeDay: () => void;
  /** Undoes closeDay: takes the moved items off the Tomorrow list, tasks editable again. */
  reopenDay: () => void;
  /** An open task with no logged time leaves the day for the Backlog. */
  moveToBacklog: (taskId: string) => void;
}
