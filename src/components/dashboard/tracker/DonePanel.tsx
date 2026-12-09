"use client";

import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDuration } from "@/lib/duration";
import { ease } from "@/lib/motion";
import { parseTrackerDuration } from "@/lib/tracker";
import { cn } from "@/lib/utils";
import { MAX_TRACKER_TASK_MINUTES, type TrackerTask } from "@/types/tracker";

const CHIPS = [15, 30, 60];
/** How long the card shows green before the task moves to Done. */
const FINISH_MS = 280;

/** Minutes the done panel offers: what's left of the estimate; null = no estimate. */
export function doneSuggestion(task: Pick<TrackerTask, "estimateMinutes" | "actualMinutes">): number | null {
  if (task.estimateMinutes === null) return null;
  return Math.max(0, task.estimateMinutes - (task.actualMinutes ?? 0));
}

/** How far the row's own content slides left while the panel is open. */
export const DONE_PANEL_SHIFT = -56;

/**
 * Slides in from the right over a task when it's ticked: "Log 40m and mark done?"
 * with Log / Change / ✕. No estimate → opens on the time field with "Just mark done".
 * Esc or a click elsewhere cancels. Render inside AnimatePresence, in a `relative` parent.
 */
export function DonePanel({
  task,
  onComplete,
  onCancel,
  className,
}: {
  task: TrackerTask;
  onComplete: (minutes: number) => void;
  onCancel: () => void;
  className?: string;
}) {
  const suggestion = doneSuggestion(task);
  const noEstimate = suggestion === null;
  const room = MAX_TRACKER_TASK_MINUTES - (task.actualMinutes ?? 0);

  const [editing, setEditing] = useState(noEstimate);
  const [field, setField] = useState(noEstimate ? "" : formatDuration(suggestion));
  const [finishing, setFinishing] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const reduce = useReducedMotion();

  const typed = field.trim() ? parseTrackerDuration(field) : 0;
  const minutes = editing ? typed : suggestion;
  const valid = minutes !== null && minutes > 0 && minutes <= room;

  // Esc or a click outside cancels. The task's own done toggle handles its own click.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    const onDown = (e: PointerEvent) => {
      const t = e.target as HTMLElement | null;
      if (!t || ref.current?.contains(t) || t.closest(`[data-done-trigger="${task.id}"]`)) return;
      onCancel();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [onCancel, task.id]);

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  const finish = (m: number) => {
    if (finishing) return;
    setFinishing(true);
    if (reduce) onComplete(m);
    else setTimeout(() => onComplete(m), FINISH_MS);
  };

  const item = {
    hidden: { opacity: 0, x: 10 },
    show: { opacity: 1, x: 0, transition: { duration: 0.26, ease: ease.out } },
  };

  return (
    <motion.div
      ref={ref}
      role="dialog"
      aria-label={`Finish “${task.title}”`}
      layout
      initial={{ clipPath: "inset(0 0 0 100% round 9px)", opacity: 0.4 }}
      animate={{ clipPath: "inset(0 0 0 0% round 9px)", opacity: 1 }}
      exit={{
        clipPath: "inset(0 0 0 100% round 9px)",
        opacity: 0,
        transition: { duration: 0.17, ease: [0.4, 0, 1, 1] },
      }}
      transition={{ duration: 0.32, ease: ease.out, layout: { duration: 0.26, ease: ease.out } }}
      className={cn(
        "absolute z-20 flex items-center gap-1.5 rounded-[9px] border py-1 pr-1 pl-3 shadow-[-16px_0_22px_-12px_rgb(0_0_0/0.55)] transition-colors duration-150",
        // Phones: across the whole row. Wider screens: the right part, wider while editing.
        "inset-x-0.5 sm:left-auto",
        editing ? "sm:w-[80%]" : "sm:w-[62%]",
        finishing ? "border-success bg-success-soft" : "border-border-strong bg-surface-3",
        className
      )}
    >
      <motion.div
        className="flex min-w-0 flex-1 items-center gap-1.5"
        initial="hidden"
        animate="show"
        variants={{ show: { transition: { staggerChildren: 0.04, delayChildren: 0.09 } } }}
      >
        {editing ? (
          <>
            <motion.label variants={item} className="shrink-0 text-xs text-muted-foreground" htmlFor={`done-${task.id}`}>
              Time
            </motion.label>
            <motion.input
              variants={item}
              ref={inputRef}
              id={`done-${task.id}`}
              value={field}
              onChange={(e) => setField(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && valid) finish(minutes!);
              }}
              placeholder="45m"
              aria-invalid={field.trim() !== "" && !valid}
              className="tabular h-7 w-[4.5rem] shrink-0 rounded-md border border-brand/60 bg-card px-2 text-[13px] text-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring aria-invalid:border-danger"
            />
            {CHIPS.map((c) => (
              <motion.button
                key={c}
                variants={item}
                type="button"
                onClick={() => setField(formatDuration(c))}
                className={cn(
                  "tabular hidden h-7 shrink-0 rounded-full px-2.5 text-xs transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring sm:inline-flex sm:items-center",
                  typed === c
                    ? "bg-foreground text-background"
                    : "border border-border-strong text-muted-foreground hover:text-foreground"
                )}
              >
                {formatDuration(c)}
              </motion.button>
            ))}
            <span className="flex-1" />
            {noEstimate && (
              <motion.div variants={item} className="shrink-0">
                <Button type="button" size="xs" variant="outline" onClick={() => finish(0)}>
                  Just mark done
                </Button>
              </motion.div>
            )}
          </>
        ) : (
          <motion.span variants={item} className="min-w-0 flex-1 truncate text-[13px] text-muted-foreground">
            Log <span className="tabular text-foreground">{formatDuration(suggestion ?? 0)}</span> and mark done?
          </motion.span>
        )}

        <motion.div variants={item} className="shrink-0">
          <Button
            type="button"
            size="xs"
            disabled={!valid}
            onClick={() => valid && finish(minutes!)}
            className="bg-success font-semibold text-primary-foreground hover:bg-success/90"
          >
            <Check strokeWidth={3} />
            <span className="tabular">Log {valid ? formatDuration(minutes!) : ""}</span>
          </Button>
        </motion.div>
        {!editing && (
          <motion.div variants={item} className="shrink-0">
            <Button type="button" size="xs" variant="outline" onClick={() => setEditing(true)}>
              Change
            </Button>
          </motion.div>
        )}
      </motion.div>

      <Button type="button" size="icon-xs" variant="ghost" aria-label="Cancel" onClick={onCancel}>
        <X />
      </Button>
    </motion.div>
  );
}
