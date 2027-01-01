"use client";

import { AnimatePresence, motion } from "motion/react";
import { Check } from "lucide-react";
import { formatDuration } from "@/lib/duration";
import { spring } from "@/lib/motion";
import { blockLadder, blockStates } from "@/lib/tracker";
import { cn } from "@/lib/utils";
import { MAX_TRACKER_TASK_MINUTES, type BlockTap, type TrackerTask } from "@/types/tracker";

/** The ladder as text, for the ⋯ menu: "50 · 40 · 30 · 20 · 10", shortened when long. */
export function ladderPreview(preset: number, estimate: number | null): string {
  const ladder = blockLadder(preset, estimate);
  const shown = ladder.slice(0, 7).join(" · ");
  return ladder.length > 7 ? `${shown} … (${ladder.length})` : shown;
}

/**
 * "Break into blocks" under a task's title: one chip per block, tapped in any
 * order. A tap logs that block; tapping a done one takes its time back. Time
 * added anywhere else fills the open blocks from the left (`blockStates`). The
 * tap that completes the last open block also marks the task done. Blocks done on
 * an earlier day stay ticked, dimmed and locked.
 */
export function BlockChips({
  task,
  readOnly,
  logRoom,
  onTap,
  onFinish,
}: {
  task: TrackerTask;
  readOnly?: boolean;
  /** Minutes the day can still take; null = not known. */
  logRoom: number | null;
  /** Add these minutes to the task (negative = take them back) and save which blocks are ticked. */
  onTap: (minutes: number, taps: BlockTap[]) => void;
  /** Log this many more minutes and mark the task done. */
  onFinish: (minutes: number) => void;
}) {
  if (!task.blockSize) return null;
  const blocks = blockStates(task);
  const actual = task.actualMinutes ?? 0;
  const doneCount = blocks.filter((b) => b.done).length;
  const left = blocks.reduce((s, b) => s + b.minutes - b.filled, 0);

  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-1" role="group" aria-label={`Blocks for ${task.title}`}>
      {blocks.map((b, i) => {
        const time = formatDuration(b.tapMinutes);
        const tooBig = !b.done && logRoom !== null && b.tapMinutes > logRoom;
        const overCap = !b.done && actual + b.tapMinutes > MAX_TRACKER_TASK_MINUTES;
        const disabled = readOnly || task.done || !b.canTap || tooBig || overCap;
        const label = b.locked
          ? `Block ${i + 1} (${b.minutes}m) done on an earlier day`
          : b.done
            ? `Block ${i + 1} (${b.minutes}m) done${disabled ? "" : `, tap to take ${time} back`}`
            : tooBig
              ? `Block ${i + 1}: ${time} doesn't fit in the day's logged time`
              : `Log block ${i + 1} (${time})${b.finishes ? " and finish the task" : ""}`;
        return (
          <button
            key={i}
            type="button"
            disabled={disabled}
            title={label}
            aria-label={label}
            aria-pressed={b.done}
            onClick={() => {
              if (b.done) onTap(-b.tapMinutes, b.tapsAfter);
              else if (b.finishes) onFinish(b.tapMinutes);
              else onTap(b.tapMinutes, b.tapsAfter);
            }}
            className={cn(
              "tabular relative inline-flex h-6 min-w-[2.625rem] items-center justify-center gap-1 overflow-hidden rounded-full border px-2 text-[11.5px] outline-none transition-[background-color,border-color,color,transform] duration-200 focus-visible:ring-[3px] focus-visible:ring-ring enabled:active:scale-95",
              b.locked
                ? "border-transparent bg-success-soft/60 text-success"
                : b.done
                  ? "border-success/45 bg-success-soft text-success enabled:hover:border-success"
                  : "border-border-strong text-foreground enabled:hover:border-brand enabled:hover:bg-brand-soft",
              disabled && !b.done && "cursor-default opacity-60"
            )}
          >
            {!b.done && b.filled > 0 && (
              <motion.span
                aria-hidden
                className="absolute inset-y-0 left-0 bg-brand/40"
                initial={false}
                animate={{ width: `${Math.round((b.filled / b.minutes) * 100)}%` }}
                transition={{ duration: 0.4 }}
              />
            )}
            <AnimatePresence initial={false}>
              {b.done && (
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
            <span className="relative">{b.minutes}m</span>
          </button>
        );
      })}
      <span className="tabular ml-1 text-[11px] text-subtle-foreground">
        {doneCount} of {blocks.length}
        {left > 0 && ` · ${formatDuration(left)} left`}
      </span>
    </div>
  );
}
