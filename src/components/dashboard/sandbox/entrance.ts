"use client";

import { type CSSProperties, type PointerEvent, useEffect, useState } from "react";

/** Shared by the list's rows and the detail page's ruler: how session marks draw in, and pointing at one. */

/** How long a ruler takes to draw from 0h to its total. */
export const SWEEP = 0.8;
/** The total line slows down as it arrives, and each mark grows as the line passes it. */
export const sweepEase = (t: number) => 1 - (1 - t) ** 2;
export const passedAt = (x: number) => (1 - Math.sqrt(1 - Math.min(Math.max(x, 0), 1))) * SWEEP;

/** Delay for `.mark-in` / `.tint-in`. */
export const at = (seconds: number) => ({ "--at": `${seconds.toFixed(3)}s` }) as CSSProperties;

export const dayText = (key: string) =>
  new Date(`${key}T00:00:00Z`).toLocaleDateString("en-GB", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
  });

/** The entrance delay, dropped once it has played: a session logged later grows in right away. */
export function useEntrance(delay: number) {
  const [playing, setPlaying] = useState(true);
  useEffect(() => {
    const id = setTimeout(() => setPlaying(false), (delay + SWEEP + 0.6) * 1000);
    return () => clearTimeout(id);
  }, [delay]);
  return playing;
}

/** Index of the mark under the pointer, from its `data-i`. */
export function usePointed() {
  const [index, setIndex] = useState<number | null>(null);
  return {
    index,
    handlers: {
      onPointerOver: (e: PointerEvent) => {
        if (e.pointerType === "touch") return;
        const i = (e.target as HTMLElement).closest<HTMLElement>("[data-i]")?.dataset.i;
        setIndex(i === undefined ? null : Number(i));
      },
      onPointerLeave: () => setIndex(null),
    },
  };
}
