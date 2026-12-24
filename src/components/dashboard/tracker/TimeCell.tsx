"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import { AnimatePresence, motion } from "motion/react";
import { RollingText } from "@/components/ui/metric";
import { formatDuration } from "@/lib/duration";
import { cn } from "@/lib/utils";
import type { TrackerTask } from "@/types/tracker";
import { DurationField } from "./fields";

type Field = "actual" | "estimate";

/** What a task's time reads as: what's left while it's open, what it took once done. */
function timeParts(task: TrackerTask): { main: string; word?: string; of?: string } | null {
  const estimate = task.estimateMinutes;
  const actual = task.actualMinutes ?? 0;
  if (task.done) {
    if (actual === 0) return null;
    return { main: formatDuration(actual), of: estimate ? `of ${formatDuration(estimate)}` : undefined };
  }
  if (estimate === null) return actual > 0 ? { main: formatDuration(actual), word: "logged" } : null;
  if (actual === 0) return { main: formatDuration(estimate) };
  if (actual > estimate) return { main: formatDuration(actual - estimate), word: "over", of: formatDuration(estimate) };
  return { main: formatDuration(estimate - actual) || "0m", word: "left", of: `of ${formatDuration(estimate)}` };
}

/**
 * One time per row, in words: "1h 50m left of 2h 30m". Click it to edit the
 * logged time and the estimate (click the part you mean); leaving the fields
 * saves them.
 */
export function TimeCell({
  task,
  readOnly,
  onUpdate,
}: {
  task: TrackerTask;
  readOnly?: boolean;
  onUpdate: (patch: Partial<TrackerTask>) => void;
}) {
  const [editing, setEditing] = useState<Field | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const backToButton = useRef(false);

  useEffect(() => {
    if (editing) box.current?.querySelector<HTMLInputElement>(`[data-time="${editing}"] input`)?.focus();
    else if (backToButton.current) button.current?.focus();
    backToButton.current = false;
  }, [editing]);

  if (editing) {
    return (
      <div
        ref={box}
        className="tabular flex h-7 items-center text-xs text-muted-foreground"
        onKeyDownCapture={(e) => {
          if (e.key === "Enter" || e.key === "Escape") backToButton.current = true;
        }}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setEditing(null);
        }}
      >
        <span data-time="actual">
          <DurationField
            value={task.actualMinutes}
            onCommit={(m) => onUpdate({ actualMinutes: m })}
            placeholder="logged"
            aria-label={`Actual time for ${task.title}`}
            className="w-[4.1rem] bg-surface-3/70"
          />
        </span>
        <span className="px-1">of</span>
        <span data-time="estimate">
          <DurationField
            value={task.estimateMinutes}
            onCommit={(m) => onUpdate({ estimateMinutes: m })}
            placeholder="est"
            aria-label={`Estimate for ${task.title}`}
            className="w-[4.1rem] bg-surface-3/70"
          />
        </span>
      </div>
    );
  }

  const parts = timeParts(task);
  const body = parts ? (
    <>
      <RollingText value={parts.main} className="font-medium text-foreground" />
      {parts.word && ` ${parts.word}`}
      {parts.of && (
        // Narrow list: on its own line, so the title keeps its room.
        <span data-part="estimate" className="text-xs @max-xl:block @max-xl:leading-4">
          {" "}
          {parts.of}
        </span>
      )}
    </>
  ) : (
    <span className="text-xs text-subtle-foreground dark:text-muted-foreground/80">{readOnly || task.done ? "no time" : "add time"}</span>
  );
  const look = "tabular block text-right text-[13px] leading-7 whitespace-nowrap text-muted-foreground";
  if (readOnly) return <span className={look}>{body}</span>;

  const open = (e: MouseEvent<HTMLButtonElement>) => {
    const onEstimate = !!(e.target as HTMLElement).closest('[data-part="estimate"]');
    setEditing(onEstimate || (!task.done && !task.actualMinutes) ? "estimate" : "actual");
  };
  return (
    <button
      ref={button}
      type="button"
      onClick={open}
      title="Change the time"
      className={cn(
        look,
        "relative -mx-1.5 rounded-md px-1.5 transition-colors outline-none hover:bg-surface-3/70 focus-visible:ring-[3px] focus-visible:ring-ring"
      )}
    >
      {/* A brief wash each time the logged time changes (not on first render). */}
      <AnimatePresence initial={false}>
        <motion.span
          key={task.actualMinutes ?? 0}
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-md bg-brand-soft"
          initial={{ opacity: 1 }}
          animate={{ opacity: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 1, ease: "easeOut" }}
        />
      </AnimatePresence>
      <span className="sr-only">Time for {task.title}: </span>
      <span className="relative">{body}</span>
    </button>
  );
}
