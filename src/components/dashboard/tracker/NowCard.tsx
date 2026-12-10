"use client";

import { forwardRef, useRef, useState } from "react";
import { AnimatePresence, motion, useDragControls } from "motion/react";
import { Check, CornerDownRight, GripVertical, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, Well } from "@/components/ui/card";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ProgressBar, RollingText } from "@/components/ui/metric";
import { formatDuration } from "@/lib/duration";
import { ease } from "@/lib/motion";
import { daysAgoLabel, formatShortDate } from "@/lib/tracker";
import { cn } from "@/lib/utils";
import {
  MAX_TRACKER_TASK_MINUTES,
  type TrackerTask,
  type TrackerTaskPatch,
} from "@/types/tracker";
import { DONE_PANEL_SHIFT, DonePanel, doneSuggestion, StrikeLine, useSettle } from "./DonePanel";

export type NowCardProps = {
  task: TrackerTask | null;
  /** Up next has tasks (otherwise the empty card says "All done for now"). */
  hasOpenTasks: boolean;
  dayDate?: string;
  readOnly: boolean;
  dropActive: boolean;
  /** Minutes the day can still take (`dayLogRoom`); null = not known yet. */
  logRoom?: number | null;
  onUpdate: (patch: TrackerTaskPatch) => void;
  /** Done panel: log `minutes` now and mark the task done. */
  onComplete: (minutes: number) => void;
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
    hasOpenTasks,
    dayDate,
    readOnly,
    dropActive,
    logRoom = null,
    onUpdate,
    onComplete,
    onRelease,
    onDragOut,
    onDragOutEnd,
  },
  ref
) {
  const controls = useDragControls();
  const draggingRef = useRef(false);
  const [panelOpen, setPanelOpen] = useState(false);
  // "+15m" that floats up from the button just pressed; key restarts it on each press.
  const [float, setFloat] = useState<{ key: number; index: number } | null>(null);
  const { settlingId, settle } = useSettle(onComplete);

  if (!task) {
    // Empty: one quiet line in a dashed drop zone, about the height of a filled Now card.
    const hint = dropActive
      ? "Drop to start"
      : !hasOpenTasks
        ? "All done for now"
        : readOnly
          ? "Nothing in progress"
          : "Drag a task here, or press ▶ to start one";
    return (
      <Card ref={ref} className={cn(dropActive && "ring-2 ring-brand/50")}>
        <Well
          className={cn(
            "flex min-h-[4.25rem] items-center gap-2 border-dashed border-border-strong px-3 py-2.5 transition-colors",
            dropActive && "border-brand/60 bg-brand-soft"
          )}
        >
          <span className="shrink-0 text-[11px] font-medium tracking-wider text-subtle-foreground uppercase">
            Now
          </span>
          <p className={cn("min-w-0 flex-1 text-center text-sm", dropActive ? "text-foreground" : "text-muted-foreground")}>
            {hint}
          </p>
          {/* Balances the label so the hint sits in the middle. */}
          <span aria-hidden className="invisible shrink-0 text-[11px] font-medium tracking-wider uppercase">
            Now
          </span>
        </Well>
      </Card>
    );
  }

  const settling = settlingId === task.id;
  const actual = task.actualMinutes ?? 0;
  const estimate = task.estimateMinutes ?? 0;
  const left = Math.max(0, estimate - actual);

  const carriedLabel = task.carriedFrom && dayDate ? daysAgoLabel(task.carriedFrom, dayDate) : null;
  const carriedTitle = task.carriedFrom ? `Carried over · first planned ${formatShortDate(task.carriedFrom)}` : undefined;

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
            "border-brand/30",
            dropActive && "ring-2 ring-brand/50"
          )}
        >
          <Well
            className={cn(
              "relative space-y-2 px-3 py-2.5 transition-colors duration-300",
              panelOpen && "overflow-hidden",
              settling && "border-success/60 bg-success-soft"
            )}
          >
            <motion.div
              className="flex flex-wrap items-center gap-x-2 gap-y-1.5"
              animate={panelOpen ? { x: DONE_PANEL_SHIFT, opacity: 0.35 } : { x: 0, opacity: 1 }}
              transition={{ duration: 0.32, ease: ease.out }}
            >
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
              <span className="shrink-0 text-[11px] font-medium tracking-wider text-brand uppercase">
                {dropActive ? "Drop to swap" : "Now"}
              </span>
              <h2
                className={cn(
                  "relative min-w-0 truncate text-sm font-semibold transition-colors duration-300",
                  settling ? "text-muted-foreground" : "text-foreground"
                )}
              >
                {task.title}
                {settling && <StrikeLine />}
              </h2>
              {carriedLabel && (
                <span
                  title={carriedTitle}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full bg-warning-soft px-2 py-0.5 text-[11px] font-medium text-warning"
                >
                  <CornerDownRight className="size-3" aria-hidden />
                  added {carriedLabel}
                </span>
              )}

              {!readOnly && (
                <div className="ml-auto flex shrink-0 items-center gap-1">
                  {QUICK_ADD.map((item, index) => {
                    const full = logRoom !== null && item.minutes > logRoom;
                    return (
                      <span key={item.minutes} className="relative">
                        <Button
                          type="button"
                          size="xs"
                          variant="secondary"
                          disabled={full}
                          title={full ? "Doesn't fit in the day's logged time" : undefined}
                          className="tabular rounded-full px-2.5"
                          onClick={() => {
                            onUpdate({
                              actualMinutes: Math.min(MAX_TRACKER_TASK_MINUTES, actual + item.minutes),
                            });
                            setFloat({ key: Date.now(), index });
                          }}
                        >
                          {item.label}
                        </Button>
                        <AnimatePresence>
                          {float?.index === index && (
                            <motion.span
                              key={float.key}
                              aria-hidden
                              className="tabular pointer-events-none absolute -top-1 left-1/2 -translate-x-1/2 text-[11px] font-semibold text-brand"
                              initial={{ opacity: 0, y: 4 }}
                              animate={{ opacity: [0, 1, 0], y: -16 }}
                              transition={{ duration: 0.75, ease: "easeOut" }}
                              onAnimationComplete={() => setFloat((f) => (f?.key === float.key ? null : f))}
                            >
                              {item.label}
                            </motion.span>
                          )}
                        </AnimatePresence>
                      </span>
                    );
                  })}
                  <Button
                    type="button"
                    size="xs"
                    data-done-trigger={task.id}
                    aria-expanded={panelOpen}
                    onClick={() => {
                      if (settling) return;
                      if (doneSuggestion(task) === 0) settle(task.id, 0);
                      else setPanelOpen((o) => !o);
                    }}
                  >
                    <Check />
                    Done
                  </Button>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        aria-label="Back to Up next"
                        onClick={onRelease}
                      >
                        <Undo2 aria-hidden />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Back to Up next</TooltipContent>
                  </Tooltip>
                </div>
              )}
            </motion.div>

            <div className="tabular flex items-center gap-3 text-xs text-muted-foreground">
              <span className="shrink-0">
                <RollingText value={actual > 0 ? formatDuration(actual) : "0m"} className="font-medium text-foreground" />
                {estimate > 0 ? ` of ${formatDuration(estimate)}` : " logged"}
              </span>
              <ProgressBar
                value={actual}
                max={estimate > 0 ? estimate : Math.max(actual, 1)}
                label={`Progress on ${task.title}`}
                glowOnChange
                className="flex-1"
              />
              {estimate > 0 && <span className="shrink-0">{left > 0 ? `${formatDuration(left)} left` : "0m left"}</span>}
            </div>
            <AnimatePresence>
              {panelOpen && (
                <DonePanel
                  key="done-panel"
                  task={task}
                  dayRoom={logRoom}
                  className="top-1.5 h-9"
                  onCancel={() => setPanelOpen(false)}
                  onComplete={(m) => {
                    setPanelOpen(false);
                    settle(task.id, m);
                  }}
                />
              )}
            </AnimatePresence>
          </Well>
        </Card>
      </motion.div>
    </div>
  );
});
