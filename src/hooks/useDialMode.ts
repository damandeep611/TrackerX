"use client";

import { useEffect, useState } from "react";
import type { DialMode } from "@/lib/day-clock";

const STORAGE_KEY = "clockeden.dialMode";

/**
 * Persisted dial mode ("24h" | "12h") in localStorage.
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
    return () => clearTimeout(id);
  }, []);

  const setMode = (next: DialMode) => {
    setModeState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Storage may be blocked.
    }
  };

  return [mode, setMode];
}
