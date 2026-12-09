"use client";

import { useEffect, useState } from "react";
import type { DialMode } from "@/lib/day-clock";

const STORAGE_KEY = "clockeden.dialMode";
/** Fired on window when any component changes the mode, so every user of the hook follows. */
const CHANGE_EVENT = "clockeden:dial-mode";

/**
 * Persisted dial mode ("24h" | "12h") in localStorage, shared by every component using it.
 * Returns "24h" before mount to avoid SSR/client hydration mismatches.
 */
export function useDialMode(): [DialMode, (next: DialMode) => void] {
  const [mode, setModeState] = useState<DialMode>("24h");

  useEffect(() => {
    const id = setTimeout(() => {
      try {
        const stored = window.localStorage.getItem(STORAGE_KEY);
        if (stored === "12h" || stored === "24h") {
          setModeState(stored);
        }
      } catch {
        // Storage may be blocked.
      }
    }, 0);
    const onChange = (e: Event) => {
      const next = (e as CustomEvent<DialMode>).detail;
      if (next === "12h" || next === "24h") setModeState(next);
    };
    window.addEventListener(CHANGE_EVENT, onChange);
    return () => {
      clearTimeout(id);
      window.removeEventListener(CHANGE_EVENT, onChange);
    };
  }, []);

  const setMode = (next: DialMode) => {
    setModeState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Storage may be blocked.
    }
    window.dispatchEvent(new CustomEvent<DialMode>(CHANGE_EVENT, { detail: next }));
  };

  return [mode, setMode];
}
