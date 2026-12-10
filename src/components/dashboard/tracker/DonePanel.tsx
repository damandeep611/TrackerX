"use client";

import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Check, Plus, X } from "lucide-react";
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

/** How long a ticked task shows its check + strike before it moves to Done. */
const SETTLE_MS = 380;

/**
 * Tick-and-settle: `settle(id, minutes)` marks the task as settling (check draws,
 * title strikes through), then completes it. Instant with reduced motion.
 */
export function useSettle(onComplete: (minutes: number) => void) {
  const reduce = useReducedMotion();
  const [settlingId, setSettlingId] = useState<string | null>(null);
  const settle = (id: string, minutes: number) => {
    if (reduce) return onComplete(minutes);
    setSettlingId(id);
    setTimeout(() => {
      // Cleared together with the completion, so a refused entry (day full) unsettles the row.
      setSettlingId(null);
      onComplete(minutes);
    }, SETTLE_MS);
  };
  return { settlingId, settle };
}

/** A check mark that draws itself in. */
export function DrawnCheck({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden fill="none">
      <motion.path
        d="M20 6 9 17l-5-5"
        stroke="currentColor"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.24, delay: 0.05, ease: ease.out }}
      />
    </svg>
  );
}

/** A line that sweeps through a title, left to right. Put it in a `relative` parent. */
export function StrikeLine() {
  return (
    <motion.span
      aria-hidden
      className="pointer-events-none absolute top-1/2 left-0 h-px w-full origin-left bg-muted-foreground"
      initial={{ scaleX: 0 }}
      animate={{ scaleX: 1 }}
      transition={{ duration: 0.28, delay: 0.08, ease: ease.out }}
    />
  );
}

/**
 * Slides in from the right over a task when it's ticked: "40m left on the estimate"
 * with Log 40m (yellow) / Done at <logged> (green) / ✕. Other amounts go in the row's
 * actual cell. No estimate → a time field with the same two buttons. When the day
 * has less room than the estimate's rest (`dayRoom`), it offers what fits.
 * Esc or a click elsewhere cancels. Render inside AnimatePresence, in a `relative` parent.
 */
export function DonePanel({
  task,
  dayRoom = null,
  onComplete,
  onCancel,
  className,
}: {
  task: TrackerTask;
  /** Minutes the day can still take (`dayLogRoom`); null = unknown yet. */
  dayRoom?: number | null;
  onComplete: (minutes: number) => void;
  onCancel: () => void;
  className?: string;
}) {
  const suggestion = doneSuggestion(task);
  // No estimate → nothing to suggest, so the panel asks for a time instead.
  const editing = suggestion === null;
  const logged = task.actualMinutes ?? 0;
  const room = Math.min(MAX_TRACKER_TASK_MINUTES - logged, dayRoom ?? Infinity);
  // The rest of the estimate, cut to what still fits in the day.
  const offered = suggestion === null ? null : Math.min(suggestion, room);

  const [field, setField] = useState("");
  const [finishing, setFinishing] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const reduce = useReducedMotion();

  const typed = field.trim() ? parseTrackerDuration(field) : 0;
  const minutes = editing ? typed : offered;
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

  // Two answers: log the rest (yellow), or mark done with what's already logged (green).
  const logButton = (
    <motion.div variants={item} className="shrink-0">
      <Button
        type="button"
        size="xs"
        variant="outline"
        disabled={!valid}
        onClick={() => valid && finish(minutes!)}
        className="border-warning/50 bg-warning-soft text-foreground hover:bg-warning/25 dark:border-warning/40 dark:bg-warning-soft dark:hover:bg-warning/25"
      >
        <Plus className="text-warning" strokeWidth={2.5} />
        <span className="tabular">Log {valid ? formatDuration(minutes!) : ""}</span>
      </Button>
    </motion.div>
  );
  const doneButton = (
    <motion.div variants={item} className="shrink-0">
      <Button
        type="button"
        size="xs"
        onClick={() => finish(0)}
        className="bg-success font-semibold text-primary-foreground hover:bg-success/90"
      >
        <Check strokeWidth={3} />
        <span className="tabular">{logged > 0 ? `Done at ${formatDuration(logged)}` : "Done"}</span>
      </Button>
    </motion.div>
  );

  return (
    <motion.div
      ref={ref}
      role="dialog"
      aria-label={`Finish “${task.title}”`}
      initial={{ clipPath: "inset(0 0 0 100% round 9px)", opacity: 0.4 }}
      animate={{ clipPath: "inset(0 0 0 0% round 9px)", opacity: 1 }}
      exit={{
        clipPath: "inset(0 0 0 100% round 9px)",
        opacity: 0,
        transition: { duration: 0.17, ease: [0.4, 0, 1, 1] },
      }}
      transition={{ duration: 0.32, ease: ease.out }}
      className={cn(
        "absolute z-20 flex items-center gap-1.5 rounded-[9px] border py-1 pr-1 pl-3 shadow-[-16px_0_22px_-12px_rgb(0_0_0/0.55)] transition-colors duration-150",
        // Phones: across the whole row. Wider screens: the right part, wider with the time field.
        "inset-x-0.5 sm:left-auto",
        editing ? "sm:w-[80%]" : "sm:w-[68%]",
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
          </>
        ) : (
          <motion.span variants={item} className="min-w-0 flex-1 truncate text-[13px] text-muted-foreground">
            <span className="tabular text-foreground">{formatDuration(suggestion)}</span>
            {offered === suggestion ? (
              " left on the estimate"
            ) : offered! > 0 ? (
              <>
                {" left · only "}
                <span className="tabular text-foreground">{formatDuration(offered!)}</span> fits in the day
              </>
            ) : (
              " left · the day is fully logged"
            )}
          </motion.span>
        )}

        {(editing || offered! > 0) && logButton}
        {doneButton}
      </motion.div>

      <Button type="button" size="icon-xs" variant="ghost" aria-label="Cancel" onClick={onCancel}>
        <X />
      </Button>
    </motion.div>
  );
}
