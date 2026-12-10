"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { History } from "lucide-react";
import { Card, CardAction, CardHeader, CardTitle, Well } from "@/components/ui/card";
import { useDialMode } from "@/hooks/useDialMode";
import { formatClock, minuteOfDay } from "@/lib/day-clock";
import { formatDuration } from "@/lib/duration";
import { ease } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { TrackerDay } from "@/types/tracker";

const SHOWN = 6;

/**
 * Every time entry of the day, newest first, at the clock time it was entered
 * (from `tracker_task_logs`). Older actual time with no log isn't listed.
 */
export function TodayLog({ day, isToday }: { day: TrackerDay; isToday: boolean }) {
  const [mode] = useDialMode();
  const [all, setAll] = useState(false);
  // Entries made after the card mounted get a short highlight as they slide in.
  const [mountedAt] = useState(() => Date.now());

  const entries = day.tasks
    .flatMap((task) =>
      task.logs.map((log, i) => ({
        // Stable across the save (the server's timestamp differs from the optimistic one by a few ms).
        key: `${task.id}:${i}`,
        at: Date.parse(log.loggedAt),
        minute: minuteOfDay(log.loggedAt, day.date),
        minutes: log.minutes,
        fromDone: log.fromDone,
        title: task.title,
        state: task.done ? "done" : task.id === day.currentTaskId ? "now" : "open",
      }))
    )
    .sort((a, b) => b.at - a.at);

  if (day.tasks.length === 0) return null;
  const total = entries.reduce((s, e) => s + e.minutes, 0);
  const shown = all ? entries : entries.slice(0, SHOWN);

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <History />
          {isToday ? "Today's log" : "Day log"}
        </CardTitle>
        {total > 0 && <CardAction className="tabular text-xs text-muted-foreground">{formatDuration(total)}</CardAction>}
      </CardHeader>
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
                className="relative grid grid-cols-[3.25rem_0.5rem_minmax(0,1fr)_auto] items-center gap-2.5 py-2"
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
                <span className="tabular text-xs text-subtle-foreground">{formatClock(e.minute, mode)}</span>
                <span
                  aria-hidden
                  className={cn(
                    "size-1.5 rounded-full",
                    e.state === "done" ? "bg-success" : e.state === "now" ? "bg-brand" : "bg-subtle-foreground"
                  )}
                />
                <span className="truncate text-[13px] text-foreground">
                  {e.title}
                  <span className="text-xs text-subtle-foreground"> · {e.fromDone ? "done" : "logged"}</span>
                </span>
                <span className="tabular text-xs font-medium text-foreground">+{formatDuration(e.minutes)}</span>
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
    </Card>
  );
}
