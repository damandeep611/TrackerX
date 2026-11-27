"use client";

import { useEffect, useState } from "react";

function currentMinute(): number {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
}

/**
 * Current local minute of the day (0..1439), updated every 60s.
 * Returns null before mount to avoid SSR/client hydration mismatches.
 */
export function useNowMinute(): number | null {
  const [minute, setMinute] = useState<number | null>(null);

  useEffect(() => {
    const tick = () => setMinute(currentMinute());
    const initId = setTimeout(tick, 0);
    const intervalId = setInterval(tick, 60_000);
    return () => {
      clearTimeout(initId);
      clearInterval(intervalId);
    };
  }, []);

  return minute;
}
