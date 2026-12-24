"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useInView } from "motion/react";

/**
 * Holds the CSS draw-ins (`.bar-in`, `.sweep-in`, `.tint-in`, `.mark-in`) inside `ref`
 * until it scrolls into view. Spread `play` on that element and `delay(seconds)` on each
 * mark. Once everything has drawn, delays are dropped, so a mark added later comes in at once.
 */
export function useDrawIn<T extends HTMLElement>(seconds = 1.4) {
  const ref = useRef<T>(null);
  const inView = useInView(ref, { once: true });
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    if (!inView) return;
    const id = setTimeout(() => setDrawn(true), seconds * 1000);
    return () => clearTimeout(id);
  }, [inView, seconds]);

  const play = { "--play": inView ? "running" : "paused" } as CSSProperties;
  const delay = (s: number) => (drawn ? undefined : ({ "--at": `${s.toFixed(3)}s` } as CSSProperties));
  return [ref, play, delay] as const;
}
