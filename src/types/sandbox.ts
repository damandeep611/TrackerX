import type { SkillInsights } from "@/lib/insights";

/** Shared shapes passed between the sandbox Server Actions and client components. */

/** A sandbox on the list page, with its logged time and recent activity. */
export interface SandboxSummary {
  id: string;
  name: string;
  targetHours: number;
  /** Key from lib/item-icons.ts; null = guess from the name. */
  icon: string | null;
  createdAt: string; // ISO
  totalMinutes: number;
  /** Minutes logged in the last 7 days (today included). */
  minutes7d: number;
  /** Minutes per day for the last 14 days, oldest → newest. */
  daily14: number[];
  lastLogged: string | null;
}

export interface SandboxMilestone {
  hourMark: number;
  label: string;
}

/**
 * What the list page draws its rulers from, per sandbox id. Separate from
 * `SandboxSummary`, which the sidebar loads on every page.
 */
export interface SandboxRuler {
  /** Sessions as [date, minutes], oldest → newest. May miss the oldest ones. */
  sessions: [date: string, minutes: number][];
  milestones: SandboxMilestone[];
}

/** The detail page header: sandbox, trend/streak/pace insights and named milestones. */
export interface SandboxOverview {
  sandbox: { id: string; name: string; targetHours: number; icon: string | null; createdAt: string };
  insights: SkillInsights;
  milestones: SandboxMilestone[];
}

export interface SandboxLog {
  id: string;
  title: string | null;
  minutes: number;
  /** The user's local calendar date, "YYYY-MM-DD". */
  date: string;
  createdAt: string; // ISO
  /** Set in the browser on a session just logged: stays the same when the saved id replaces the temporary one. */
  key?: string;
}

export type NewSandboxLog = {
  sandboxId: string;
  minutes: number;
  /** The user's local calendar date, "YYYY-MM-DD". */
  date: string;
  title?: string | null;
};

/** Spacing of the auto markers on the dial (owner decision: every 20h). */
export const MILESTONE_STEP_HOURS = 20;
