"use client";

import { motion } from "motion/react";
import { formatClock, type DayPlan, type DialMode } from "@/lib/day-clock";
import { formatDuration } from "@/lib/duration";
import { ease } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { pointsAt } from "./task-focus";

/** The finest step that keeps the row at `max` ticks or fewer. */
function tickStep(total: number, steps: number[], max: number) {
  return steps.find((s) => total / s <= max) ?? steps[steps.length - 1];
}

/** Logged time against the estimate, as the edge of a ruler: every sixth tick is taller. */
export function TaskTicks({ actual, estimate, label }: { actual: number; estimate: number; label: string }) {
  const total = Math.max(estimate || actual, 1);
  const step = tickStep(total, [2.5, 5, 10, 15], 48);
  const count = Math.max(1, Math.ceil(total / step));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={Math.min(actual, total)}
      className="flex h-4 min-w-24 flex-1 items-end justify-between sm:max-w-[26rem]"
    >
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          aria-hidden
          className={cn(
            "w-0.5 rounded-full transition-colors duration-300",
            i % 6 === 0 || i === count - 1 ? "h-4" : "h-3",
            // A tick lights once its middle is logged.
            (i + 0.5) * step <= actual ? "bg-brand" : "bg-foreground/15"
          )}
          style={{ transitionDelay: `${Math.min(i, 40) * 8}ms` }}
        />
      ))}
    </div>
  );
}

/**
 * The work left against the time left, on one strip: a tick per 5 minutes (more
 * on long days), a taller one where a task starts, a line where the window ends
 * and amber for what falls past it.
 */
export function WorkTicks({
  plan,
  currentId,
  mode,
  focusedId,
}: {
  plan: DayPlan;
  currentId: string | null;
  mode: DialMode;
  focusedId: string | null;
}) {
  const { workLeft, timeLeft, windowEnd, finish } = plan;
  const total = Math.max(workLeft, timeLeft ?? 0);
  if (total <= 0) return null;
  const step = tickStep(total, [5, 10, 15, 20, 30], 72);
  const count = Math.max(1, Math.ceil(total / step));

  const spans: { id: string; from: number; to: number }[] = [];
  let sum = 0;
  for (const item of plan.items) {
    if (item.minutes === 0) continue;
    spans.push({ id: item.id, from: sum, to: sum + item.minutes });
    sum += item.minutes;
  }
  const ticks = Array.from({ length: count }, (_, i) => {
    const minute = Math.min((i + 0.5) * step, total - 0.01);
    return { minute, task: spans.find((s) => minute >= s.from && minute < s.to)?.id ?? null };
  });
  const dimmed = focusedId !== null && spans.some((s) => s.id === focusedId);

  const endAt = timeLeft === null ? null : (timeLeft / total) * 100;
  const finishAt = (workLeft / total) * 100;
  const over = timeLeft !== null && workLeft > timeLeft;

  return (
    <div className="relative pt-5" aria-hidden>
      {endAt !== null && windowEnd !== null && (
        <>
          <span
            className="absolute top-0.5 bottom-[1.3rem] z-10 w-px bg-foreground/70 transition-[left] duration-500 ease-out"
            style={{ left: `min(${endAt}%, calc(100% - 1px))` }}
          />
          <span
            className={cn("tabular absolute top-0 text-[11px] leading-4 whitespace-nowrap text-foreground", endAt > 25 ? "pr-1.5" : "pl-1.5")}
            style={endAt > 25 ? { right: `${100 - endAt}%` } : { left: `${endAt}%` }}
          >
            {formatClock(windowEnd, mode)}
          </span>
        </>
      )}
      <div className="flex h-6 items-end justify-between">
        {ticks.map((t, i) => {
          const starts = t.task !== null && t.task !== ticks[i - 1]?.task;
          const past = t.task !== null && timeLeft !== null && t.minute > timeLeft;
          return (
            <motion.span
              key={i}
              {...(t.task ? pointsAt(t.task) : {})}
              // A wide hit area around a 2px tick.
              className="flex h-6 flex-1 items-end justify-center first:justify-start last:justify-end"
              initial={{ opacity: 0, scaleY: 0.2 }}
              animate={{ opacity: 1, scaleY: 1 }}
              transition={{ duration: 0.3, delay: 0.25 + i * 0.006, ease: ease.out }}
              style={{ originY: 1 }}
            >
              <span
                className={cn(
                  "w-0.5 rounded-full transition-[height,background-color,opacity] duration-300",
                  t.task === null ? "h-2 bg-border-strong" : starts ? "h-6" : "h-[13px]",
                  past ? "bg-warning" : t.task !== null && (t.task === currentId || starts || t.task === focusedId ? "bg-brand" : "bg-brand/60"),
                  dimmed && t.task !== focusedId && "opacity-25"
                )}
              />
            </motion.span>
          );
        })}
      </div>
      <div className="tabular relative mt-1 h-4 text-[11px] leading-4 text-subtle-foreground dark:text-muted-foreground">
        {finishAt > 38 && <span className="absolute left-0">now</span>}
        {workLeft > 0 && (
          <span
            className={cn("absolute whitespace-nowrap", over && "text-warning", finishAt <= 75 && "-translate-x-1/2")}
            style={finishAt > 75 ? { right: `${100 - finishAt}%` } : { left: `max(${finishAt}%, 2rem)` }}
          >
            {formatClock(finish, mode)}
          </span>
        )}
      </div>
    </div>
  );
}

/** The strip in words, under it. */
export function WorkSentence({ plan, mode }: { plan: DayPlan; mode: DialMode }) {
  const { workLeft, timeLeft, finish, items } = plan;
  if (workLeft === 0) {
    return (
      <p className="text-[13px] text-muted-foreground">
        {items.length === 0 ? "Nothing left to do." : "None of the open tasks has an estimate left."}
      </p>
    );
  }
  const spare = timeLeft === null ? null : timeLeft - workLeft;
  return (
    <p className="text-[13px] text-muted-foreground">
      Done around <span className="tabular text-foreground">{formatClock(finish, mode)}</span>
      {spare !== null && spare < 0 && (
        <>
          , <span className="tabular text-warning">{formatDuration(-spare)}</span> past your window
        </>
      )}
      {spare !== null && spare > 0 && (
        <>
          , with <span className="tabular text-success">{formatDuration(spare)}</span> to spare
        </>
      )}
      {spare === 0 && ", right as your window ends"}.
    </p>
  );
}
