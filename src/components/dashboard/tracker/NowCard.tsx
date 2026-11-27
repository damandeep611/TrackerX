"use client";

import { forwardRef, useRef } from "react";
import { motion, useDragControls } from "motion/react";
import { Check, CornerDownRight, GripVertical, Play, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardHeader, CardTitle, Well } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/metric";
import { formatDuration } from "@/lib/duration";
import { formatShortDate, shiftDate } from "@/lib/tracker";
import { cn } from "@/lib/utils";
import {
  MAX_TRACKER_TASK_MINUTES,
  type TrackerTask,
  type TrackerTaskPatch,
} from "@/types/tracker";

export type NowCardProps = {
  task: TrackerTask | null;
  nextUp: TrackerTask | null;
  dayDate?: string;
  readOnly: boolean;
  dropActive: boolean;
  onUpdate: (patch: TrackerTaskPatch) => void;
  onStart: (taskId: string) => void;
  onRelease: () => void;
  onDragOut?: (point: { x: number; y: number } | null) => void;
  onDragOutEnd?: (point: { x: number; y: number }) => void;
};

const QUICK_ADD = [
  { label: "+15m", minutes: 15 },
  { label: "+30m", minutes: 30 },
  { label: "+1h", minutes: 60 },
];

function pointerPoint(event: MouseEvent | TouchEvent | PointerEvent): { x: number; y: number } | null {
  if ("clientX" in event && typeof event.clientX === "number") {
    return { x: event.clientX, y: event.clientY };
  }
  if ("changedTouches" in event && event.changedTouches.length > 0) {
    const t = event.changedTouches[0];
    return { x: t.clientX, y: t.clientY };
  }
  return null;
}

export const NowCard = forwardRef<HTMLDivElement, NowCardProps>(function NowCard(
  {
    task,
    nextUp,
    dayDate,
    readOnly,
    dropActive,
    onUpdate,
    onStart,
    onRelease,
    onDragOut,
    onDragOutEnd,
  },
  ref
) {
  const controls = useDragControls();
  const draggingRef = useRef(false);

  if (!task) {
    return (
      <Card ref={ref} className={cn(dropActive && "ring-2 ring-brand/50")}>
        <CardHeader>
          <CardTitle>Now</CardTitle>
          {!readOnly && (
            <CardAction>
              <span className="text-xs text-muted-foreground">
                Drag a task here or press ▶ to start it
              </span>
            </CardAction>
          )}
        </CardHeader>

        <Well className="border-dashed border-border-strong p-5 text-center">
          <p className="text-sm text-foreground">
            {dropActive ? "Drop to start" : nextUp ? "Nothing in progress" : "All done for now"}
          </p>
          {nextUp && !dropActive && (
            <p className="mt-1 text-xs text-muted-foreground">Pick what you&apos;re working on next.</p>
          )}
          {nextUp && !readOnly && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-3 max-w-full"
              onClick={() => onStart(nextUp.id)}
            >
              <Play className="size-3.5" aria-hidden />
              <span className="truncate">Start &ldquo;{nextUp.title}&rdquo;</span>
            </Button>
          )}
        </Well>
      </Card>
    );
  }

  const actual = task.actualMinutes ?? 0;
  const estimate = task.estimateMinutes ?? 0;
  const left = Math.max(0, estimate - actual);

  const carriedLabel = task.carriedFrom
    ? dayDate && task.carriedFrom === shiftDate(dayDate, -1)
      ? "yesterday"
      : formatShortDate(task.carriedFrom).split(" ")[0]
    : null;

  return (
    <div ref={ref}>
      <motion.div
        drag={!readOnly}
        dragSnapToOrigin
        dragListener={false}
        dragControls={controls}
        onDragStart={() => {
          draggingRef.current = true;
        }}
        onDrag={(event) => {
          if (!draggingRef.current) return;
          onDragOut?.(pointerPoint(event));
        }}
        onDragEnd={(event) => {
          draggingRef.current = false;
          onDragOut?.(null);
          const pt = pointerPoint(event);
          if (pt) onDragOutEnd?.(pt);
        }}
      >
        <Card
          className={cn(
            "border-brand/40 shadow-[0_0_0_3px_color-mix(in_oklch,var(--brand)_6%,transparent),0_0_28px_-10px_color-mix(in_oklch,var(--brand)_50%,transparent)]",
            dropActive && "ring-2 ring-brand/50"
          )}
        >
          <CardHeader>
            <CardTitle>{dropActive ? "Drop to swap" : "Now"}</CardTitle>
            {!readOnly && (
              <CardAction>
                <Button type="button" variant="ghost" size="xs" onClick={onRelease}>
                  <Undo2 className="size-3.5" aria-hidden />
                  Back to Up next
                </Button>
              </CardAction>
            )}
          </CardHeader>

          <Well className="p-4 sm:p-5">
            <div className="flex flex-wrap items-center gap-2">
              {!readOnly && (
                <button
                  type="button"
                  aria-label="Drag back to Up next"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    controls.start(e);
                  }}
                  className="-ml-1 flex size-6 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-subtle-foreground transition-colors hover:bg-surface-3 hover:text-foreground active:cursor-grabbing"
                >
                  <GripVertical className="size-4" aria-hidden />
                </button>
              )}
              <h2 className="text-xl font-semibold tracking-tight text-foreground">{task.title}</h2>
              {carriedLabel && (
                <span className="inline-flex items-center gap-1 rounded-full bg-warning-soft px-2 py-0.5 text-[11px] font-medium text-warning">
                  <CornerDownRight className="size-3" aria-hidden />
                  from {carriedLabel}
                </span>
              )}
            </div>

            {task.notes && <p className="mt-1 text-sm text-muted-foreground">{task.notes}</p>}

            <div className="mt-4 flex flex-wrap items-center gap-3.5">
              <div className="min-w-[16rem] flex-1 space-y-1.5">
                <div className="tabular flex items-center justify-between text-xs text-muted-foreground">
                  <span>
                    <span className="font-medium text-foreground">
                      {actual > 0 ? formatDuration(actual) : "0m"}
                    </span>
                    {estimate > 0 ? ` of ${formatDuration(estimate)}` : " logged"}
                  </span>
                  {estimate > 0 && (
                    <span>{left > 0 ? `${formatDuration(left)} left` : "0m left"}</span>
                  )}
                </div>
                <ProgressBar
                  value={actual}
                  max={estimate > 0 ? estimate : Math.max(actual, 1)}
                  label={`Progress on ${task.title}`}
                />
              </div>

              {!readOnly && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {QUICK_ADD.map((item) => (
                    <Button
                      key={item.minutes}
                      type="button"
                      size="sm"
                      variant="secondary"
                      className="tabular rounded-full"
                      onClick={() =>
                        onUpdate({
                          actualMinutes: Math.min(MAX_TRACKER_TASK_MINUTES, actual + item.minutes),
                        })
                      }
                    >
                      {item.label}
                    </Button>
                  ))}
                  <Button type="button" size="sm" onClick={() => onUpdate({ done: true })}>
                    <Check />
                    Done
                  </Button>
                </div>
              )}
            </div>
          </Well>
        </Card>
      </motion.div>
    </div>
  );
});
