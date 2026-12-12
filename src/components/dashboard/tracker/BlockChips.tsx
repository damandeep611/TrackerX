"use client";

import { AnimatePresence, motion } from "motion/react";
import { Check } from "lucide-react";
import { formatDuration } from "@/lib/duration";
import { spring } from "@/lib/motion";
import { blockLadder } from "@/lib/tracker";
import { cn } from "@/lib/utils";
import { MAX_TRACKER_TASK_MINUTES, type TrackerTask } from "@/types/tracker";

/** The ladder as text, for the ⋯ menu: "50 · 40 · 30 · 20 · 10", shortened when long. */
export function ladderPreview(preset: number, estimate: number | null): string {
  const ladder = blockLadder(preset, estimate);
  const shown = ladder.slice(0, 7).join(" · ");
  return ladder.length > 7 ? `${shown} … (${ladder.length})` : shown;
}

/**
 * "Break into blocks" under a task's title: one chip per block. Which blocks
 * are done comes from the logged time, so time added anywhere else counts too.
 * A chip logs up to the end of its block; the last one also marks the task done.
 */
export function BlockChips({
  task,
  readOnly,
  logRoom,
  onLog,
  onFinish,
}: {
  task: TrackerTask;
  readOnly?: boolean;
  /** Minutes the day can still take; null = not known. */
  logRoom: number | null;
  /** Log this many more minutes on the task. */
  onLog: (minutes: number) => void;
  /** Log this many more minutes and mark the task done. */
  onFinish: (minutes: number) => void;
}) {
  if (!task.blockSize) return null;
  const ladder = blockLadder(task.blockSize, task.estimateMinutes);
  const actual = task.actualMinutes ?? 0;
  const total = ladder.reduce((s, m) => s + m, 0);

  const chips = [];
  let start = 0;
  let nextFound = false;
  let doneCount = 0;
  for (let i = 0; i < ladder.length; i++) {
    const minutes = ladder[i];
    const end = start + minutes;
    const done = actual >= end;
    const partial = !done && actual > start ? (actual - start) / minutes : 0;
    const next = !done && !nextFound;
    if (next) nextFound = true;
    if (done) doneCount++;
    chips.push({ i, minutes, done, partial, next, need: end - actual, last: i === ladder.length - 1 });
    start = end;
  }
  const left = Math.max(0, total - actual);

  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-1" role="group" aria-label={`Blocks for ${task.title}`}>
      {chips.map((c) => {
        const tooBig = logRoom !== null && c.need > logRoom;
        const overCap = actual + c.need > MAX_TRACKER_TASK_MINUTES;
        const disabled = readOnly || c.done || task.done || tooBig || overCap;
        const label = c.done
          ? `Block ${c.i + 1} (${c.minutes}m) logged`
          : tooBig
            ? `Block ${c.i + 1}: ${formatDuration(c.need)} doesn't fit in the day's logged time`
            : `Log block ${c.i + 1} (${formatDuration(c.need)})${c.last ? " and finish the task" : ""}`;
        return (
          <button
            key={c.i}
            type="button"
            disabled={disabled}
            title={label}
            aria-label={label}
            onClick={() => (c.last ? onFinish(c.need) : onLog(c.need))}
            className={cn(
              "tabular relative inline-flex h-6 min-w-[2.625rem] items-center justify-center gap-1 overflow-hidden rounded-full border px-2 text-[11.5px] outline-none transition-[background-color,border-color,color,transform] duration-200 focus-visible:ring-[3px] focus-visible:ring-ring enabled:active:scale-95",
              c.done
                ? "border-success/45 bg-success-soft text-success"
                : c.next || c.partial > 0
                  ? "border-brand/70 bg-brand-soft text-foreground enabled:hover:border-brand"
                  : "border-border-strong text-muted-foreground enabled:hover:border-brand/70 enabled:hover:text-foreground",
              disabled && !c.done && "cursor-default opacity-60"
            )}
          >
            {c.partial > 0 && (
              <motion.span
                aria-hidden
                className="absolute inset-y-0 left-0 bg-brand/40"
                initial={false}
                animate={{ width: `${Math.round(c.partial * 100)}%` }}
                transition={{ duration: 0.4 }}
              />
            )}
            <AnimatePresence initial={false}>
              {c.done && (
                <motion.span
                  key="check"
                  initial={{ scale: 0.4, opacity: 0, width: 0 }}
                  animate={{ scale: 1, opacity: 1, width: "auto", transition: spring }}
                  exit={{ scale: 0.4, opacity: 0, width: 0 }}
                  className="relative inline-flex"
                >
                  <Check className="size-3" strokeWidth={3} aria-hidden />
                </motion.span>
              )}
            </AnimatePresence>
            <span className="relative">{c.minutes}m</span>
          </button>
        );
      })}
      <span className="tabular ml-1 text-[11px] text-subtle-foreground">
        {doneCount} of {ladder.length}
        {left > 0 && ` · ${formatDuration(left)} left`}
      </span>
    </div>
  );
}
