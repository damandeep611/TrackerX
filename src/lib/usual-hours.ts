import { MAX_AVAILABLE_MINUTES } from "@/types/tracker";

/** A day's window: minutes after midnight, and how long. It may end the next morning. */
export type HoursWindow = { from: number; minutes: number };
export type WindowPart = "start" | "end" | "all";

/** Drags and arrow keys land on quarter hours. */
export const HOURS_STEP = 15;
const MIN_WINDOW = 60;
const DAY = 1440;

const snap = (m: number) => Math.round(m / HOURS_STEP) * HOURS_STEP;
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

/**
 * Moves one end of the window, or all of it, by some minutes. `pastMidnight` lets the
 * end cross midnight (arrow keys); a drag stops there, since the bar ends at midnight.
 */
export function moveWindow(w: HoursWindow, part: WindowPart, by: number, pastMidnight = false): HoursWindow {
  if (by === 0) return w;
  const { from, minutes } = w;
  const end = from + minutes;
  const overnight = end > DAY;
  // A window typed in shorter than an hour can still be moved.
  const shortest = Math.min(MIN_WINDOW, minutes);

  if (part === "all") {
    const moved = snap(from + by);
    return { from: overnight ? clamp(moved, DAY - minutes, DAY - HOURS_STEP) : clamp(moved, 0, Math.min(DAY - minutes, DAY - 1)), minutes };
  }
  if (part === "start") {
    const moved = clamp(snap(from + by), Math.max(0, end - MAX_AVAILABLE_MINUTES), Math.min(DAY - HOURS_STEP, end - shortest));
    return { from: moved, minutes: end - moved };
  }
  let earliest = from + shortest;
  let latest = from + MAX_AVAILABLE_MINUTES;
  if (!pastMidnight) {
    if (overnight) earliest = Math.max(earliest, DAY);
    else latest = Math.min(latest, DAY);
  }
  return { from, minutes: clamp(snap(end + by), earliest, latest) - from };
}

/** The window as shares (0 to 1) of a midnight-to-midnight bar: two pieces when it ends the next morning. */
export function windowPieces({ from, minutes }: HoursWindow): { left: number; width: number }[] {
  const end = from + minutes;
  const piece = (a: number, b: number) => ({ left: a / DAY, width: (b - a) / DAY });
  return end > DAY ? [piece(from, DAY), piece(0, end - DAY)] : [piece(from, end)];
}
