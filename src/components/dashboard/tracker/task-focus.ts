"use client";

import { useSyncExternalStore } from "react";

/**
 * The task being pointed at on Today, shared by the rows, the dial, the ticks
 * under it and the log, so each lights the same task. A tiny store instead of
 * context: only the parts showing that task re-render.
 */
let focused: string | null = null;
const listeners = new Set<() => void>();

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};

export function focusTask(id: string | null) {
  if (id === focused) return;
  focused = id;
  listeners.forEach((fn) => fn());
}

export const useFocusedTask = () => useSyncExternalStore(subscribe, () => focused, () => null);

export const useIsTaskFocused = (id: string) => useSyncExternalStore(subscribe, () => focused === id, () => false);

/** Spread on anything that stands for a task. Mouse and pen only: a tap shouldn't leave it lit. */
export const pointsAt = (id: string) => ({
  onPointerEnter: (e: { pointerType: string }) => {
    if (e.pointerType !== "touch") focusTask(id);
  },
  onPointerLeave: () => focusTask(null),
});
