import type { SkillInsights } from "@/lib/insights";

/** Shared shapes passed between the sandbox Server Actions and client components. */

/** A sandbox on the list page, with its logged time. */
export interface SandboxSummary {
  id: string;
  name: string;
  targetHours: number;
  /** Key from lib/item-icons.ts; null = guess from the name. */
  icon: string | null;
  createdAt: string; // ISO
  totalMinutes: number;
  lastLogged: string | null;
}

export interface SandboxMilestone {
  hourMark: number;
  label: string;
}

/**
 * The rest of what the list page shows, per sandbox id. Separate from
 * `SandboxSummary`, which the sidebar loads on every page.
 */
export interface SandboxShelfItem {
  /** The last few sessions, newest first. */
  recent: { title: string | null; minutes: number; date: string }[];
  milestones: SandboxMilestone[];
  /** Recent pace (`recentPace`); 0 after more than 10 days without a session. */
  weeklyMinutes: number;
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

/** Length of a stretch (owner decision: every 20h). */
export const MILESTONE_STEP_HOURS = 20;
