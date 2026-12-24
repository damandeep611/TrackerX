"use client";

import { useLayoutEffect, type RefObject } from "react";
import { useReducedMotion } from "motion/react";

/** A row about to become (or stop being) the current task, and where it was. */
let flight: { id: string; top: number; at: number } | null = null;

function land(row: HTMLElement | null, id: string) {
  if (!row || flight?.id !== id) return;
  const from = flight.top - row.getBoundingClientRect().top;
  const fresh = performance.now() - flight.at < 600;
  flight = null;
  if (!fresh) return;
  row.animate(
    [
      { transform: `translateY(${from}px)`, zIndex: 5 },
      { transform: "translateY(0)", zIndex: 5 },
    ],
    { duration: 420, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
  );
}

function takeOff(row: HTMLElement | null, id: string) {
  if (row) flight = { id, top: row.getBoundingClientRect().top, at: performance.now() };
}

/**
 * Starting or pausing a task mounts its row somewhere else; the new row glides
 * in from where the old one was. Call the returned function just before the move.
 */
export function useRowGlide(ref: RefObject<HTMLDivElement | null>, id: string) {
  const reduce = useReducedMotion();
  useLayoutEffect(() => land(ref.current, id), [ref, id]);
  return () => {
    if (!reduce) takeOff(ref.current, id);
  };
}
