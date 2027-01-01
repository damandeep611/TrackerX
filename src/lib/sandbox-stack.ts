import { daysAtPace, finishDate } from "@/lib/forecast";
import { dateKey } from "@/lib/insights";
import { stretchMarkers } from "@/lib/milestones";
import { MILESTONE_STEP_HOURS, type SandboxLog, type SandboxMilestone } from "@/types/sandbox";
import { MAX_ENTRY_MINUTES } from "@/types/skillDashboardTypes";

/**
 * Sandboxes as the shelf and the page draw them: each fills from the bottom, its target
 * split into stretches of 20h, its sessions stacked as layers. Pure, no DB access.
 */

/**
 * A sandbox has no colour of its own in the database: it takes the next one in the order
 * the sandboxes were made, so the sidebar, the shelf and its page always agree.
 */
const COLORS = ["#10b981", "#0ea5e9", "#f59e0b", "#8b5cf6", "#f43f5e", "#3b82f6", "#f97316", "#6366f1"];

export function sandboxColors(list: readonly { id: string; createdAt: string }[]): Record<string, string> {
  const made = [...list].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  return Object.fromEntries(made.map((s, i) => [s.id, COLORS[i % COLORS.length]]));
}

const STEP = MILESTONE_STEP_HOURS * 60;

export interface Stretch {
  /** In minutes of the sandbox's total. */
  from: number;
  to: number;
  /** The hours it ends at; names are saved under it. */
  hourMark: number;
  label: string | null;
  /** The label, or its hours: "20 to 40h". */
  name: string;
  /** Only ends at a multiple of 20h can be named. */
  nameable: boolean;
  /** Time past the target. */
  beyond: boolean;
}

/** From 0h to the target; once that is reached, one more for the time past it. */
export function sandboxStretches(targetHours: number, totalMinutes: number, named: SandboxMilestone[]): Stretch[] {
  let from = 0;
  const list = stretchMarkers(targetHours, totalMinutes, named).map(({ hourMark, label }) => {
    const s: Stretch = {
      from,
      to: hourMark * 60,
      hourMark,
      label,
      name: label ?? `${from / 60} to ${hourMark}h`,
      nameable: hourMark % MILESTONE_STEP_HOURS === 0,
      beyond: false,
    };
    from = s.to;
    return s;
  });
  if (totalMinutes >= from) {
    const to = from + (Math.floor((totalMinutes - from) / STEP) + 1) * STEP;
    list.push({ from, to, hourMark: to / 60, label: null, name: "Past the target", nameable: false, beyond: true });
  }
  return list;
}

/** What a stretch leads to: its name, "the 40h mark" or "your 60h target". */
export const stretchGoal = (s: Stretch, targetHours: number) =>
  s.label ?? (s.hourMark === targetHours ? `your ${targetHours.toLocaleString("en-US")}h target` : `the ${s.hourMark}h mark`);

/** The stretch the next session lands in. */
export const currentStretch = (stretches: readonly Stretch[], totalMinutes: number) =>
  Math.max(0, stretches.findIndex((s) => totalMinutes < s.to));

export interface Layer {
  log: SandboxLog;
  from: number;
  to: number;
}

/** Sessions end to end, oldest first. Time from sessions that aren't loaded is `earlier`, at the bottom. */
export function sessionLayers(logs: readonly SandboxLog[], totalMinutes: number): { earlier: number; layers: Layer[] } {
  const ordered = [...logs].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
  const earlier = Math.max(0, totalMinutes - ordered.reduce((s, l) => s + l.minutes, 0));
  let at = earlier;
  return { earlier, layers: ordered.map((log) => ({ log, from: at, to: (at += log.minutes) })) };
}

/** When `minutes` more are done at the recent pace, in words; null without one. */
export function dateAtPace(minutes: number, weeklyMinutes: number, today: string): string | null {
  const days = daysAtPace(minutes, weeklyMinutes);
  return days === null ? null : finishDate(dateKey(new Date(Date.parse(`${today}T00:00:00Z`) + days * 86_400_000)), today);
}

/** What was worked on lately, newest first, each once. */
export function recentTitles(logs: readonly SandboxLog[], count: number): string[] {
  const titles = new Map<string, string>();
  for (const { title } of logs) {
    if (title && !titles.has(title.toLowerCase())) titles.set(title.toLowerCase(), title);
    if (titles.size === count) break;
  }
  return [...titles.values()];
}

/** How long a session with this title usually is: the last three, to the nearest 5 minutes. */
export function usualLength(logs: readonly SandboxLog[], title: string): number | null {
  const last = logs.filter((l) => l.title?.toLowerCase() === title.toLowerCase()).slice(0, 3);
  if (last.length === 0) return null;
  const average = last.reduce((s, l) => s + l.minutes, 0) / last.length;
  return Math.min(Math.max(Math.round(average / 5) * 5, 5), MAX_ENTRY_MINUTES);
}
