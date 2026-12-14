"use client";

import { motion } from "motion/react";
import { Moon, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, Well } from "@/components/ui/card";
import { formatClock, type DialMode } from "@/lib/day-clock";
import { formatDuration } from "@/lib/duration";
import { fadeIn } from "@/lib/motion";
import type { TrackerDay } from "@/types/tracker";

/**
 * Takes Up next's place once "Close the day" ran: when it closed, what moved to
 * the next day's list, what stayed behind, and Reopen day. The day's tasks are
 * read-only until it's reopened.
 */
export function ClosedDayCard({
  day,
  nextDayLabel,
  mode,
  disabled,
  onReopen,
  onReview,
  bare = false,
}: {
  day: TrackerDay;
  nextDayLabel: string;
  mode: DialMode;
  /** Another day is loading, or a past day is only being viewed. */
  disabled?: boolean;
  onReopen: () => void;
  /** Opens the End of day sheet (one thing learned, tomorrow's list). */
  onReview: () => void;
  /** Inside the Today tabs card: no card of its own. */
  bare?: boolean;
}) {
  const open = day.tasks.filter((t) => !t.done);
  const moved = open.filter((t) => t.carry).length;
  const stayed = open.filter((t) => !t.carry);
  const done = day.tasks.length - open.length;
  const logged = day.tasks.reduce((s, t) => s + (t.actualMinutes ?? 0), 0);
  const closed = day.closedAt ? new Date(day.closedAt) : null;
  const at = closed ? formatClock(closed.getHours() * 60 + closed.getMinutes(), mode) : "";

  const summary = [
    moved > 0 && `${moved} moved to ${nextDayLabel.toLowerCase() === "tomorrow" ? "tomorrow" : nextDayLabel}`,
    `${done} done`,
    logged > 0 && `${formatDuration(logged)} logged`,
  ]
    .filter(Boolean)
    .join(" · ");

  const content = (
    <>
        <Well className="flex flex-wrap items-center gap-3.5 px-4 py-3.5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-3 text-chart-2">
            <Moon className="size-4" aria-hidden />
          </span>
          <div className="min-w-[12rem] flex-1">
            <p className="text-[15px] font-semibold text-foreground">
              Day closed{at && <span className="tabular"> at {at}</span>}
            </p>
            <p className="mt-0.5 text-[13px] text-muted-foreground">
              {summary}. Tasks are read-only until you reopen the day.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button variant="ghost" onClick={onReview}>
              Review
            </Button>
            <Button variant="outline" onClick={onReopen} disabled={disabled}>
              <RotateCcw />
              Reopen day
            </Button>
          </div>
        </Well>
        {stayed.length > 0 && (
          <p className="px-2.5 pb-1.5 text-xs leading-relaxed text-subtle-foreground">
            Left on this day, not done:{" "}
            <span className="text-muted-foreground">{stayed.map((t) => t.title).join(" · ")}</span>
          </p>
        )}
    </>
  );

  return (
    <motion.div variants={fadeIn} initial="hidden" animate="show" className={bare ? "flex flex-col gap-3" : undefined}>
      {bare ? content : <Card>{content}</Card>}
    </motion.div>
  );
}
