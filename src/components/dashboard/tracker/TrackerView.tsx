"use client";

import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Lock, Moon, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader, PageShell } from "@/components/ui/page";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useDialMode } from "@/hooks/useDialMode";
import { useNowMinute } from "@/hooks/useNowMinute";
import { fitInWindow, formatClock } from "@/lib/day-clock";
import { formatDuration } from "@/lib/duration";
import { dayLogRoom, relativeDayLabel, shiftDate } from "@/lib/tracker";
import { RollingText } from "@/components/ui/metric";
import type { TrackerCarryIn, TrackerDay, TrackerDayActions, TrackerDaySummary } from "@/types/tracker";
import { CarryInBanner } from "./CarryInBanner";
import { DayClockCard } from "./DayClockCard";
import { EndOfDayCard } from "./EndOfDayCard";
import { NowCard } from "./NowCard";
import { ReminderNote } from "./ReminderNote";
import { TaskTable } from "./TaskTable";
import { TodayLog } from "./TodayLog";
import { TomorrowCard } from "./TomorrowCard";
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
  const nowRef = useRef<HTMLDivElement>(null);
  const upNextRef = useRef<HTMLDivElement>(null);
  const [dropOnNow, setDropOnNow] = useState(false);
  const [dropOnUpNext, setDropOnUpNext] = useState(false);
  const nowMinute = useNowMinute();
  const [dialMode] = useDialMode();
  const readOnly = loading || (!isToday && editingPast !== day.date);
  // What the day can still take in logged time (today: up to now; a past day: 24h).
  const logRoom = nowMinute === null ? null : dayLogRoom(day.date, today, nowMinute, day.tasks);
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
            <ReminderNote
              className="mt-3"
              value={day.reminder}
              readOnly={readOnly}
              onChange={(reminder) => actions.updateDay({ reminder: reminder || null })}
            />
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

          {isToday && carryIn && (
            <CarryInBanner
              carryIn={carryIn}
              today={today}
              onImport={actions.importCarryIn}
              onDismiss={actions.dismissCarryIn}
            />
          )}

          {/* Phones: dial, tasks, then log + tomorrow. Wide: tasks on the left, the rail on the right. */}
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_21rem] lg:grid-rows-[auto_1fr] xl:grid-cols-[minmax(0,1fr)_23rem]">
            <div className="lg:col-start-2 lg:row-start-1">
              <DayClockCard
                day={day}
                today={today}
                isToday={isToday}
                isPast={day.date < today}
                readOnly={readOnly}
                actions={actions}
                nextDayLabel={relativeDayLabel(shiftDate(day.date, 1), today)}
              />
            </div>
            <div className="min-w-0 space-y-4 lg:col-start-1 lg:row-span-2 lg:row-start-1">
              {(() => {
                const open = day.tasks.filter((t) => !t.done);
                const current = open.find((t) => t.id === day.currentTaskId) ?? null;
                const rest = open.filter((t) => t.id !== current?.id);
                const done = day.tasks.filter((t) => t.done);
                const nextDayLabel = relativeDayLabel(shiftDate(day.date, 1), today);

                const restPlanned = rest.reduce((s, t) => s + (t.estimateMinutes ?? 0), 0);
                const doneActual = done.reduce((s, t) => s + (t.actualMinutes ?? 0), 0);
                let hasDrift = false;
                let drift = 0;
                for (const t of done) {
                  if (t.estimateMinutes && t.actualMinutes) {
                    hasDrift = true;
                    drift += t.actualMinutes - t.estimateMinutes;
                  }
                }

                // Today only: how many Up next tasks still fit before the window ends.
                const fit = isToday && !readOnly && nowMinute !== null ? fitInWindow(day, current, rest, nowMinute) : null;
                const until = fit ? formatClock(fit.windowEnd, dialMode) : "";
                const fitMarker = fit && {
                  count: fit.count,
                  label:
                    fit.count === 0
                      ? `Nothing more fits before ${until}`
                      : fit.count === rest.length
                        ? `${rest.length === 1 ? "It fits" : `All ${rest.length} fit`} before ${until}`
                        : `${fit.count} fit before ${until}`,
                };

                const wrapUp = (inCard: boolean) => (
                  <WrapUpBar
                    inCard={inCard}
                    isToday={isToday}
                    readOnly={readOnly}
                    openCount={open.length}
                    nextDayLabel={nextDayLabel}
                    onOpen={() => setReviewOpen(true)}
                  />
                );

                const pointIn = (pt: { x: number; y: number } | null, el: HTMLElement | null) => {
                  if (!pt || !el) return false;
                  const r = el.getBoundingClientRect();
                  return pt.x >= r.left && pt.x <= r.right && pt.y >= r.top && pt.y <= r.bottom;
                };

                return (
                  <>
                    <NowCard
                      ref={nowRef}
                      task={current}
                      hasOpenTasks={rest.length > 0}
                      dayDate={day.date}
                      readOnly={readOnly}
                      dropActive={dropOnNow}
                      logRoom={logRoom}
                      onUpdate={(patch) => current && actions.updateTask(current.id, patch)}
                      onComplete={(minutes) => current && actions.completeTask(current.id, minutes)}
                      onRelease={() => actions.setCurrent(null)}
                      onDragOut={(pt) => {
                        const over = pointIn(pt, upNextRef.current);
                        setDropOnUpNext((prev) => (prev === over ? prev : over));
                      }}
                      onDragOutEnd={(pt) => {
                        setDropOnUpNext(false);
                        if (pointIn(pt, upNextRef.current)) {
                          actions.setCurrent(null);
                        }
                      }}
                    />

                    <TaskTable
                      dayDate={day.date}
                      cardRef={upNextRef}
                      cardClassName={cn(dropOnUpNext && "ring-2 ring-brand/50")}
                      title="Up next"
                      tasks={rest}
                      readOnly={readOnly}
                      autoFocusAdd={autoFocusAdd}
                      emptyText={current ? "Nothing else queued." : "No tasks were planned this day."}
                      onMakeCurrent={(taskId) => actions.setCurrent(taskId)}
                      dropTarget={nowRef}
                      fitMarker={fitMarker}
                      logRoom={logRoom}
                      onDropOnTarget={(taskId) => actions.setCurrent(taskId)}
                      onDragOverTarget={setDropOnNow}
                      actions={{
                        ...actions,
                        reorderTasks: (newRestIds) => {
                          if (!current) {
                            actions.reorderTasks([...newRestIds, ...done.map((t) => t.id)]);
                            return;
                          }
                          const currentIndex = open.findIndex((t) => t.id === current.id);
                          const merged = [...newRestIds];
                          merged.splice(
                            Math.min(Math.max(currentIndex, 0), merged.length),
                            0,
                            current.id
                          );
                          actions.reorderTasks([...merged, ...done.map((t) => t.id)]);
                        },
                      }}
                      headerRight={
                        rest.length > 0 ? (
                          <span className="tabular text-xs text-muted-foreground">
                            {rest.length}
                            {restPlanned > 0 ? ` · ${formatDuration(restPlanned)} planned` : ""}
                          </span>
                        ) : null
                      }
                    />

                    {done.length > 0 && (
                      <TaskTable
                        footer={wrapUp(true)}
                        dayDate={day.date}
                        title="Done"
                        tasks={done}
                        readOnly={readOnly}
                        showAdd={false}
                        reorderable={false}
                        collapsible
                        defaultCollapsed={done.length > 3}
                        actions={actions}
                        headerRight={
                          <span className="tabular text-xs text-muted-foreground">
                            <RollingText value={String(done.length)} />
                            {doneActual > 0 ? ` · ${formatDuration(doneActual)}` : ""}
                            {hasDrift && (
                              <>
                                {" · "}
                                <span
                                  className={
                                    drift > 0
                                      ? "text-warning"
                                      : drift < 0
                                        ? "text-success"
                                        : "text-foreground"
                                  }
                                >
                                  {drift > 0
                                    ? `+${formatDuration(drift)}`
                                    : drift < 0
                                      ? `−${formatDuration(-drift)}`
                                      : "0m"}
                                </span>
                                {" vs estimates"}
                              </>
                            )}
                          </span>
                        }
                      />
                    )}

                    {done.length === 0 && wrapUp(false)}
                  </>
                );
              })()}
            </div>
            <div className="grid min-w-0 gap-4 lg:col-start-2 lg:row-start-2">
              <TodayLog day={day} isToday={isToday} />
              <TomorrowCard
                label={relativeDayLabel(shiftDate(day.date, 1), today)}
                items={day.tomorrow}
                readOnly={readOnly}
                actions={actions}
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

function WrapUpBar({
  inCard,
  isToday,
  readOnly,
  openCount,
  nextDayLabel,
  onOpen,
}: {
  /** Inside the Done card (under its list) instead of a card of its own. */
  inCard: boolean;
  isToday: boolean;
  readOnly: boolean;
  openCount: number;
  nextDayLabel: string;
  onOpen: () => void;
}) {
  return (
    <section
      className={cn(
        "flex flex-wrap items-center justify-between gap-3",
        inCard ? "px-2.5 pt-2 pb-1" : "rounded-2xl border border-border bg-card px-4 py-3.5"
      )}
    >
      <p className="min-w-0 text-sm text-muted-foreground">
        {isToday ? (
          openCount > 0 ? (
            <>
              <span className="font-medium text-foreground">Wrap up</span> · {openCount} open{" "}
              {openCount === 1 ? "task" : "tasks"} will move to {nextDayLabel} unless you tick them.
            </>
          ) : (
            <>
              <span className="font-medium text-foreground">Wrap up</span> · everything&apos;s done. Note
              one thing you learned.
            </>
          )
        ) : (
          <>
            <span className="font-medium text-foreground">End of day</span> · What moved on, what you
            learned and the plan for the next day.
          </>
        )}
      </p>
      <div className="flex shrink-0 items-center gap-2">
        {isToday ? (
          <>
            <Button variant="outline" onClick={onOpen}>
              Plan tomorrow
            </Button>
            <Button onClick={onOpen}>
              <Moon />
              Close the day
            </Button>
          </>
        ) : (
          <Button variant="outline" onClick={onOpen}>
            <Moon />
            {readOnly ? "View review" : "Open review"}
          </Button>
        )}
      </div>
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
