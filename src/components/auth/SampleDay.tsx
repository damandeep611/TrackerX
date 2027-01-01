"use client";

import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { DayClock } from "@/components/dashboard/tracker/DayClock";
import type { ClockSegment } from "@/lib/day-clock";
import { formatDuration } from "@/lib/duration";
import { ease } from "@/lib/motion";

/** Minutes after midnight. The last one is still being worked on. */
const ENTRIES = [
  { title: "Answer the post", from: 545, to: 580 },
  { title: "Read chapter 8", from: 590, to: 655 },
  { title: "Edit the holiday photos", from: 665, to: 740 },
  { title: "Spanish listening", from: 780, to: 825 },
  { title: "Write the grant application", from: 840, to: 880 },
];
const LATER: ClockSegment[] = [
  { from: 890, to: 940, kind: "planned", done: false, over: false, task: 5 },
  { from: 950, to: 1030, kind: "planned", done: false, over: false, task: 6 },
];
const STEP_MS = 800;
const TASKS = ["a", "b", "c", "d", "e", "f", "g"];
const TOTAL = ENTRIES.reduce((sum, e) => sum + e.to - e.from, 0);

/** Beside the sign-in: the dial fills in a made-up day, one entry at a time. */
export function SampleDay() {
  const reduce = useReducedMotion();
  const [step, setStep] = useState(0);
  const over = step > ENTRIES.length;
  useEffect(() => {
    if (over) return;
    // Reduced motion: the whole day at once. Set here, not while rendering, so the first paint matches the server's.
    const id = setTimeout(() => setStep((n) => (reduce ? ENTRIES.length + 1 : n + 1)), reduce ? 0 : STEP_MS);
    return () => clearTimeout(id);
  }, [reduce, over, step]);

  const entries = ENTRIES.slice(0, step);
  const last = entries.at(-1);
  const segments: ClockSegment[] = entries.map((e, task) => ({ from: e.from, to: e.to, kind: "logged", done: task < ENTRIES.length - 1, over: false, task }));
  const line = over ? { text: "Written down by mid-afternoon:", minutes: TOTAL } : last && { text: last.title, minutes: last.to - last.from };

  return (
    <div className="grid justify-items-center" aria-hidden>
      <div className="pointer-events-none w-[min(23rem,82vw)]">
        <DayClock
          segments={over ? [...segments, ...LATER] : segments}
          start={540}
          available={540}
          hasWindow
          nowMinute={last?.to ?? 540}
          isPast={false}
          mode="12h"
          timeMode="12h"
          taskIds={TASKS}
          focusedId={null}
          ariaLabel="A sample day"
          className="max-w-none"
        />
      </div>
      <p className="mt-6 h-6 text-[15px] text-muted-foreground">
        {line && (
          <motion.span key={line.text} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: ease.out }} className="inline-block">
            {line.text} <b className="tabular font-medium text-foreground">{formatDuration(line.minutes)}</b>
          </motion.span>
        )}
      </p>
    </div>
  );
}
