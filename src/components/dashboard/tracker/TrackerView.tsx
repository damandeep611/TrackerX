"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, Lock, Moon, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader, PageShell } from "@/components/ui/page";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { relativeDayLabel, shiftDate, summarizeDay } from "@/lib/tracker";
import type { TrackerCarryIn, TrackerDay, TrackerDayActions, TrackerDaySummary } from "@/types/tracker";
import { CarryInBanner } from "./CarryInBanner";
import { AvailableCard, DayCard } from "./DayCard";
import { EndOfDayCard } from "./EndOfDayCard";
import { ReminderNote } from "./ReminderNote";
import { TaskTable } from "./TaskTable";
import { TrackerHistory } from "./TrackerHistory";

export type TrackerTab = "day" | "history";

const fmt = (key: string, opts: Intl.DateTimeFormatOptions) =>
  new Date(`${key}T00:00:00Z`).toLocaleDateString("en-GB", { ...opts, timeZone: "UTC" });

/**
 * /dashboard/tracker. Presentational: data in, actions out, so the design
 * preview and the real page (React Query) share it. Day vs history is picked
 * from the sidebar (Today / History).
 */
export function TrackerView({
  today,
  day,
  carryIn,
  history,
  historyLoading,
  loading = false,
  actions,
  tab,
  onTab,
  onNavigate,
  /** Oldest date that can be opened with the ‹ button. */
  earliest,
  autoFocusAdd,
}: {
  today: string;
  day: TrackerDay;
  carryIn: TrackerCarryIn | null;
  history: TrackerDaySummary[];
  historyLoading?: boolean;
  /** Another day is loading: show this one read-only and dimmed. */
  loading?: boolean;
  actions: TrackerDayActions;
  tab: TrackerTab;
  onTab: (tab: TrackerTab) => void;
  onNavigate: (date: string) => void;
  earliest?: string;
  autoFocusAdd?: boolean;
}) {
  const isToday = day.date === today;
  const [editingPast, setEditingPast] = useState<string | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const readOnly = loading || (!isToday && editingPast !== day.date);
  const summary = summarizeDay(day);
  const go = (d: string) => {
    setEditingPast(null);
    onNavigate(d);
  };

  if (tab === "history") {
    return (
      <PageShell className="space-y-5">
        <PageHeader
          eyebrow="Every day you planned"
          title="History"
          actions={
            <Button variant="outline" size="sm" onClick={() => onTab("day")}>
              Back to today
            </Button>
          }
        />
        {historyLoading ? (
          <div className="space-y-7" aria-busy="true" aria-label="Loading history">
            <Skeleton className="ml-auto h-8 w-44 rounded-lg" />
            {Array.from({ length: 2 }).map((_, i) => (
              <div key={i} className="space-y-2.5">
                <Skeleton className="h-4 w-48" />
                <Skeleton className="h-72 rounded-2xl" />
              </div>
            ))}
          </div>
        ) : (
          <TrackerHistory
            days={history}
            today={today}
            onOpenDay={(d) => {
              go(d);
              onTab("day");
            }}
          />
        )}
      </PageShell>
    );
  }

  return (
    <TooltipProvider delayDuration={300}>
      <PageShell className="space-y-5">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <p className="text-sm text-muted-foreground">
              {fmt(day.date, { month: "long" })}
              {!isToday && <span className="text-subtle-foreground"> · {relativeDayLabel(day.date, today)}</span>}
            </p>
            <h1 className="mt-0.5 text-4xl leading-none font-semibold tracking-tight text-foreground">
              {fmt(day.date, { weekday: "long" })}
            </h1>
          </div>
          <WeekStrip date={day.date} today={today} earliest={earliest} onNavigate={go} />
        </header>

        <div
          aria-busy={loading || undefined}
          className={cn("space-y-5 transition-opacity duration-200", loading && "pointer-events-none opacity-60")}
        >
          {!isToday && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface-2 px-3.5 py-2 text-xs text-muted-foreground">
              <span className="flex items-center gap-2">
                {readOnly ? <Lock className="size-3.5" aria-hidden /> : <Pencil className="size-3.5" aria-hidden />}
                {readOnly ? "You're looking at a past day." : "Editing a past day. Changes save as you go."}
              </span>
              <Button
                size="xs"
                variant={readOnly ? "outline" : "secondary"}
                onClick={() => setEditingPast(readOnly ? day.date : null)}
              >
                {readOnly ? "Edit" : "Done editing"}
              </Button>
            </div>
          )}

          <ReminderNote
            value={day.reminder}
            readOnly={readOnly}
            onChange={(reminder) => actions.updateDay({ reminder: reminder || null })}
          />

          {isToday && carryIn && (
            <CarryInBanner
              carryIn={carryIn}
              today={today}
              onImport={actions.importCarryIn}
              onDismiss={actions.dismissCarryIn}
            />
          )}

          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_21rem] xl:grid-cols-[minmax(0,1fr)_23rem]">
            <div className="order-2 min-w-0 space-y-4 lg:order-1">
              <TaskTable tasks={day.tasks} readOnly={readOnly} actions={actions} autoFocusAdd={autoFocusAdd} />
              <CloseDayPrompt
                isToday={isToday}
                readOnly={readOnly}
                open={day.tasks.filter((t) => !t.done).length}
                onOpen={() => setReviewOpen(true)}
              />
            </div>
            <div className="order-1 grid gap-4 sm:grid-cols-2 lg:order-2 lg:grid-cols-1">
              <DayCard summary={summary} isToday={isToday} />
              <AvailableCard
                available={day.availableMinutes}
                readOnly={readOnly}
                onChange={(availableMinutes) => actions.updateDay({ availableMinutes })}
              />
            </div>
          </div>
        </div>

        <Sheet open={reviewOpen} onOpenChange={setReviewOpen}>
          <SheetContent side="right" className="w-full gap-0 overflow-y-auto sm:max-w-md">
            <SheetHeader>
              <SheetTitle>{isToday ? "Close the day" : `Review · ${relativeDayLabel(day.date, today)}`}</SheetTitle>
              <SheetDescription>Carry over what&apos;s left, note one thing you learned, plan tomorrow.</SheetDescription>
            </SheetHeader>
            <div className="px-4 pb-6">
              <EndOfDayCard day={day} readOnly={readOnly} actions={actions} />
            </div>
          </SheetContent>
        </Sheet>
      </PageShell>
    </TooltipProvider>
  );
}

/** "Done for today?" under the tasks; opens the end-of-day review. */
function CloseDayPrompt({
  isToday,
  readOnly,
  open,
  onOpen,
}: {
  isToday: boolean;
  readOnly: boolean;
  open: number;
  onOpen: () => void;
}) {
  return (
    <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-border-strong p-5">
      <div className="min-w-0">
        <p className="font-medium text-foreground">{isToday ? "Done for today?" : "End of day"}</p>
        <p className="mt-0.5 text-sm text-muted-foreground">
          {isToday
            ? open > 0
              ? `Carry over what's left (${open}), note one thing you learned, plan tomorrow.`
              : "Note one thing you learned and plan tomorrow."
            : "What moved on, what you learned and the plan for the next day."}
        </p>
      </div>
      <Button variant={isToday ? "default" : "outline"} onClick={onOpen}>
        <Moon />
        {isToday ? "Close the day" : readOnly ? "View review" : "Open review"}
      </Button>
    </section>
  );
}

/**
 * Seven days ending today (or around the open day when it's older), with
 * ‹ › for one day back/forward. The open day is a filled circle.
 */
function WeekStrip({
  date,
  today,
  earliest,
  onNavigate,
}: {
  date: string;
  today: string;
  earliest?: string;
  onNavigate: (date: string) => void;
}) {
  const end = date < shiftDate(today, -6) ? shiftDate(date, 3) : today;
  const days = Array.from({ length: 7 }, (_, i) => shiftDate(end, i - 6));
  const prev = shiftDate(date, -1);
  const next = shiftDate(date, 1);

  return (
    <nav aria-label="Pick a day" className="flex items-end gap-1">
      <NavButton
        label={relativeDayLabel(prev, today)}
        disabled={!!earliest && prev < earliest}
        onClick={() => onNavigate(prev)}
        icon={<ChevronLeft />}
        aria="Previous day"
      />
      <ol className="flex items-end gap-0.5">
        {days.map((d) => {
          const selected = d === date;
          const isToday = d === today;
          const disabled = !!earliest && d < earliest;
          return (
            <li key={d}>
              <button
                type="button"
                disabled={disabled}
                aria-current={selected ? "date" : undefined}
                aria-label={relativeDayLabel(d, today)}
                onClick={() => onNavigate(d)}
                className="group grid w-10 justify-items-center gap-1 rounded-lg py-1 outline-none focus-visible:ring-[3px] focus-visible:ring-ring disabled:opacity-40"
              >
                <span className={cn("text-[11px]", isToday ? "font-medium text-foreground" : "text-subtle-foreground")}>
                  {isToday ? "today" : fmt(d, { weekday: "short" }).toLowerCase()}
                </span>
                <span
                  className={cn(
                    "tabular flex size-8 items-center justify-center rounded-full text-sm transition-colors",
                    selected
                      ? "bg-foreground text-background"
                      : "text-muted-foreground group-hover:bg-surface-3 group-hover:text-foreground"
                  )}
                >
                  {fmt(d, { day: "numeric" })}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <NavButton
        label={relativeDayLabel(next, today)}
        disabled={next > today}
        onClick={() => onNavigate(next)}
        icon={<ChevronRight />}
        aria="Next day"
      />
    </nav>
  );
}

function NavButton({
  label,
  disabled,
  onClick,
  icon,
  aria,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  aria: string;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button size="icon-sm" variant="ghost" aria-label={aria} disabled={disabled} onClick={onClick} className="mb-1">
          {icon}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
