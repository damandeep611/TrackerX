import { formatClock, type DialMode } from "@/lib/day-clock";
import type { HistoryAxis } from "@/lib/history";

/** Day, bar, total: shared by the rows and the scale above them so the hours line up. */
export const ROW_GRID =
  "grid grid-cols-[4.75rem_minmax(0,1fr)_3.75rem] items-center gap-x-2.5 px-2 @2xl:grid-cols-[6.25rem_minmax(0,1fr)_4.5rem] @2xl:gap-x-4";

export const pos = (m: number, a: HistoryAxis) => ((Math.min(Math.max(m, a.from), a.to) - a.from) / (a.to - a.from)) * 100;
export const span = (from: number, to: number, a: HistoryAxis) => Math.max(pos(to, a) - pos(from, a), 0);

/** "7 am" / "1 pm" on the 12h clock, "07:00" on the 24h one. */
export function hourLabel(minute: number, mode: DialMode): string {
  if (mode === "24h") return formatClock(minute, mode);
  const h = Math.floor((((minute % 1440) + 1440) % 1440) / 60);
  const m = ((minute % 60) + 60) % 60;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h >= 12 ? "pm" : "am"}`;
}

const inUtc = (key: string, options: Intl.DateTimeFormatOptions) =>
  new Date(`${key}T00:00:00Z`).toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });
export const dayMonth = (key: string) => inUtc(key, { day: "numeric", month: "short" });
export const weekday = (key: string) => inUtc(key, { weekday: "long" });
