import { formatClock, type ClockSegment, type DialMode } from "@/lib/day-clock";
import type { TrackerDaySummary } from "@/types/tracker";

/** Label column · bar · total column; on phones the bar drops under the label and total. */
export const ROW_GRID =
  "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 sm:grid-cols-[7rem_minmax(0,1fr)_7.5rem]";
export const BAR_CELL = "order-last col-span-2 sm:order-none sm:col-span-1 sm:col-start-2 sm:row-start-1";
export const END_CELL = "justify-self-end sm:col-start-3 sm:row-start-1";

export interface DayLine {
  date: string;
  day: TrackerDaySummary | null;
  /** Logged time only, where it happened. */
  segments: ClockSegment[];
  window: { from: number; to: number } | null;
}

/** The hours every row (and the strip on top) is drawn against. */
export interface Axis {
  from: number;
  to: number;
  ticks: number[];
}

export interface UsualDay {
  /** Logged time per half hour, 0–1 of the busiest one. */
  bins: number[];
  /** Start of the three hours with the most logged time. */
  peakFrom: number;
  /** Average logged on the days worked, today left out (it isn't over); null when today is the only one. */
  minutes: number | null;
}

export const pos = (m: number, a: Axis) => ((Math.min(Math.max(m, a.from), a.to) - a.from) / (a.to - a.from)) * 100;
export const span = (from: number, to: number, a: Axis) => Math.max(pos(to, a) - pos(from, a), 0);

export const segmentColor = (s: ClockSegment) => (s.over ? "bg-warning" : s.done ? "bg-success" : "bg-brand");

/** "7 am" / "1 pm" on the 12h dial, "07:00" on the 24h one. */
export function hourLabel(minute: number, mode: DialMode): string {
  if (mode === "24h") return formatClock(minute, mode);
  const h = Math.floor((((minute % 1440) + 1440) % 1440) / 60);
  const m = ((minute % 60) + 60) % 60;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h >= 12 ? "pm" : "am"}`;
}
