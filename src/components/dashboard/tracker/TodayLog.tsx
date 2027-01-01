"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Well } from "@/components/ui/card";
import { useDialMode } from "@/hooks/useDialMode";
import { useNowMinute } from "@/hooks/useNowMinute";
import { formatClock, minuteOfDay } from "@/lib/day-clock";
import { formatDuration } from "@/lib/duration";
import { ease } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { TrackerDay } from "@/types/tracker";
import { pointsAt } from "./task-focus";

const SHOWN = 6;

export type LogEntry = {
  key: string;
  taskId: string;
  at: number;
  minute: number;
  minutes: number;
  title: string;
  done: boolean;
};

/**
 * Every time entry of the day, newest first, at the clock time it was entered
 * (from `tracker_task_logs`). Older actual time with no log isn't listed.
 */
export function logEntries(day: TrackerDay): LogEntry[] {
  return day.tasks
    .flatMap((task) =>
      task.logs.map((log, i) => ({
        // Stable across the save (the server's timestamp differs from the optimistic one by a few ms).
        key: `${task.id}:${i}`,
        taskId: task.id,
        at: Date.parse(log.loggedAt),
        minute: minuteOfDay(log.loggedAt, day.date),
        minutes: log.minutes,
        title: task.title,
        done: task.done,
      }))
    )
    .sort((a, b) => b.at - a.at);
}

/** The log's list (inside the rail card's Log tab). */
export function TodayLogList({ entries }: { entries: LogEntry[] }) {
  const [mode] = useDialMode();
  // The server doesn't know the time zone, so the times wait for the browser.
  const clockKnown = useNowMinute() !== null;
  const [all, setAll] = useState(false);
  // Entries made after the list mounted get a short highlight as they slide in.
  const [mountedAt] = useState(() => Date.now());
  const shown = all ? entries : entries.slice(0, SHOWN);

  return (
      <Well className="px-3.5 py-1">
        {entries.length === 0 ? (
          <p className="py-3 text-[13px] text-muted-foreground">
            Nothing logged yet. Time you add shows up here at the time you added it.
          </p>
        ) : (
          <ol className="divide-y divide-border/70">
            <AnimatePresence initial={false}>
            {shown.map((e) => (
              <motion.li
                key={e.key}
                layout="position"
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.28, ease: ease.out }}
                {...pointsAt(e.taskId)}
                className={cn(
                  "relative grid items-center gap-2.5 rounded-md py-2",
                  mode === "12h"
                    ? "grid-cols-[3.9rem_0.375rem_minmax(0,1fr)_auto]"
                    : "grid-cols-[2.5rem_0.375rem_minmax(0,1fr)_auto]"
                )}
              >
                {e.at > mountedAt && (
                  <motion.span
                    aria-hidden
                    className="pointer-events-none absolute inset-x-[-0.5rem] inset-y-0.5 rounded-md bg-brand-soft"
                    initial={{ opacity: 1 }}
                    animate={{ opacity: 0 }}
                    transition={{ duration: 1.3, delay: 0.2, ease: "easeOut" }}
                  />
                )}
                <span className="tabular text-xs whitespace-nowrap text-muted-foreground">{clockKnown && formatClock(e.minute, mode)}</span>
                <span
                  aria-hidden
                  className={cn("size-1.5 rounded-full", e.done ? "bg-success" : "bg-brand")}
                />
                <span className="truncate text-[13px] text-foreground">{e.title}</span>
                <span className="tabular text-xs font-medium text-foreground">{formatDuration(e.minutes)}</span>
              </motion.li>
            ))}
            </AnimatePresence>
          </ol>
        )}
        {entries.length > SHOWN && (
          <button
            type="button"
            onClick={() => setAll((v) => !v)}
            className="mb-1 w-full rounded-md py-1.5 text-xs text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring"
          >
            {all ? "Show fewer" : `Show all ${entries.length}`}
          </button>
        )}
      </Well>
  );
}
