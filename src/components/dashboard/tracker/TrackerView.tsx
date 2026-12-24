"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Lock, Moon, Pencil, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader, PageShell } from "@/components/ui/page";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useDialMode } from "@/hooks/useDialMode";
import { useNowMinute } from "@/hooks/useNowMinute";
import { useSettings } from "@/hooks/useSettings";
import { fitInWindow, formatClock, planAhead } from "@/lib/day-clock";
import { formatDuration } from "@/lib/duration";
import { dayLogRoom, daysBetween, relativeDayLabel, shiftDate } from "@/lib/tracker";
import type {
  BacklogItem,
  TrackerBacklogActions,
  TrackerCarryIn,
  TrackerDay,
  TrackerDayActions,
  TrackerDaySummary,
} from "@/types/tracker";
import { BACKLOG_OLD_DAYS, BacklogPanel } from "./BacklogCard";
import { CarryInBanner } from "./CarryInBanner";
import { ClosedDayCard } from "./ClosedDayCard";
import { DayClockCard } from "./DayClockCard";
import { DayRailCard } from "./DayRailCard";
import { EndOfDayCard } from "./EndOfDayCard";
import { ReminderNote } from "./ReminderNote";
import { focusTask } from "./task-focus";
import { TaskTable } from "./TaskTable";
import { TaskTabs } from "./TaskTabs";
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
  backlog,
  backlogActions,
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
  /** Tasks with no day yet (the Backlog tab on every day). */
  backlog: BacklogItem[];
  backlogActions: TrackerBacklogActions;
  tab: TrackerTab;
  onTab: (tab: TrackerTab) => void;
  onNavigate: (date: string) => void;
  earliest?: string;
  autoFocusAdd?: boolean;
}) {
  const isToday = day.date === today;
  const [editingPast, setEditingPast] = useState<string | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const nowMinute = useNowMinute();
  const [dialMode] = useDialMode();
  const settings = useSettings();
  // Changing day or leaving the page drops the task being pointed at.
  useEffect(() => () => focusTask(null), [day.date, tab]);
  const readOnly = loading || (!isToday && editingPast !== day.date);
  // "Close the day" locks the tasks (and the window) until Reopen day; the note and Tomorrow stay editable.
  const closed = !!day.closedAt;
  const tasksReadOnly = readOnly || closed;
  // A closed day's open tasks moved on (or stay undone): the dial shows only what was logged.
  const dialDay: TrackerDay = closed
    ? { ...day, currentTaskId: null, tasks: day.tasks.map((t) => (t.done ? t : { ...t, estimateMinutes: null })) }
    : day;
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
          <div className="space-y-4" aria-busy="true" aria-label="Loading history">
            <Skeleton className="h-5 w-full max-w-xl" />
            <Skeleton className="h-[32rem] rounded-2xl" />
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
            <h1 className="text-[28px] leading-tight font-semibold tracking-tight text-foreground">
              {fmt(day.date, { weekday: "long" })}{" "}
              <span className="font-normal whitespace-nowrap text-muted-foreground">
                {fmt(day.date, { day: "numeric", month: "long" })}
              </span>
            </h1>
            {settings.showNote && (
              <ReminderNote
                className="mt-1.5"
                value={day.reminder}
                readOnly={readOnly}
                onChange={(reminder) => actions.updateDay({ reminder: reminder || null })}
              />
            )}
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
                day={dialDay}
                today={today}
                isToday={isToday}
                isPast={day.date < today}
                readOnly={tasksReadOnly}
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

                const openLeft = open.reduce((s, t) => s + Math.max(0, (t.estimateMinutes ?? 0) - (t.actualMinutes ?? 0)), 0);
                const doneActual = done.reduce((s, t) => s + (t.actualMinutes ?? 0), 0);
                // Estimate vs actual over the done tasks that have both.
                let donePlanned = 0;
                let doneTook = 0;
                for (const t of done) {
                  if (t.estimateMinutes && t.actualMinutes) {
                    donePlanned += t.estimateMinutes;
                    doneTook += t.actualMinutes;
                  }
                }
                const drift = doneTook - donePlanned;
                const oldBacklog = backlog.filter((b) => daysBetween(b.addedOn, today) >= BACKLOG_OLD_DAYS).length;
                const backlogMinutes = backlog.reduce((s, b) => s + (b.estimateMinutes ?? 0), 0);

                // Today only: how many Up next tasks still fit before the window ends.
                const fit = isToday && !tasksReadOnly && nowMinute !== null ? fitInWindow(day, current, rest, nowMinute) : null;
                const plan = isToday && !tasksReadOnly && nowMinute !== null ? planAhead(day, current, rest, nowMinute) : null;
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

                const wrapUp = (
                  <WrapUpBar
                    isToday={isToday}
                    readOnly={readOnly}
                    openCount={open.length}
                    dayIsOver={plan !== null && plan.windowEnd !== null && plan.timeLeft === 0}
                    nextDayLabel={nextDayLabel}
                    onOpen={() => setReviewOpen(true)}
                  />
                );

                const upNext = closed ? (
                  <ClosedDayCard
                    bare
                    day={day}
                    nextDayLabel={nextDayLabel}
                    mode={dialMode}
                    disabled={readOnly}
                    onReopen={actions.reopenDay}
                    onReview={() => setReviewOpen(true)}
                  />
                ) : (
                  <TaskTable
                    dayDate={day.date}
                    bare
                    tasks={rest}
                    current={current}
                    onReleaseCurrent={() => actions.setCurrent(null)}
                    readOnly={tasksReadOnly}
                    autoFocusAdd={autoFocusAdd}
                    emptyText="No tasks were planned this day."
                    onMakeCurrent={(taskId) => actions.setCurrent(taskId)}
                    fitMarker={fitMarker}
                    schedule={settings.showStartTimes && isToday && !tasksReadOnly ? { plan, mode: dialMode } : null}
                    logRoom={logRoom}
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
                  />
                );

                const doneList = (
                  <>
                    {donePlanned > 0 && (
                      <p className="tabular flex flex-wrap gap-x-4 gap-y-1 px-2.5 text-[13px] text-muted-foreground">
                        <span>
                          Planned <span className="text-foreground">{formatDuration(donePlanned)}</span>
                        </span>
                        <span>
                          Took <span className="text-foreground">{formatDuration(doneTook)}</span>
                        </span>
                        <span className={drift > 0 ? "text-warning" : drift < 0 ? "text-success" : "text-foreground"}>
                          {drift > 0 ? `+${formatDuration(drift)}` : drift < 0 ? `−${formatDuration(-drift)}` : "On"}{" "}
                          <span className="text-muted-foreground">{drift === 0 ? "the estimates" : "vs estimates"}</span>
                        </span>
                      </p>
                    )}
                    <TaskTable
                      bare
                      dayDate={day.date}
                      tasks={done}
                      readOnly={tasksReadOnly}
                      showAdd={false}
                      reorderable={false}
                      emptyText="Nothing done yet. Ticked tasks land here."
                      actions={actions}
                    />
                  </>
                );

                return (
                  <TaskTabs
                    footer={closed ? undefined : wrapUp}
                    tabs={[
                      {
                        id: "next",
                        label: "Up next",
                        count: open.length,
                        sub: openLeft > 0 ? `${formatDuration(openLeft)} left` : undefined,
                        content: upNext,
                      },
                      {
                        id: "done",
                        label: "Done",
                        count: done.length,
                        sub: doneActual > 0 ? `${formatDuration(doneActual)} logged` : undefined,
                        content: doneList,
                      },
                      {
                        id: "backlog",
                        label: "Backlog",
                        count: backlog.length,
                        sub:
                          oldBacklog > 0
                            ? `${oldBacklog} waiting ${BACKLOG_OLD_DAYS}d+`
                            : backlogMinutes > 0
                              ? `${formatDuration(backlogMinutes)} estimated`
                              : undefined,
                        content: (
                          <BacklogPanel
                            items={backlog}
                            today={today}
                            dayLabel={isToday ? "today" : relativeDayLabel(day.date, today)}
                            nextDayLabel={nextDayLabel}
                            canAddToDay={!tasksReadOnly}
                            canAddToTomorrow={!readOnly}
                            readOnly={loading}
                            actions={backlogActions}
                          />
                        ),
                      },
                    ]}
                  />
                );
              })()}
            </div>
            <div className="grid min-w-0 gap-4 lg:col-start-2 lg:row-start-2">
              <DayRailCard
                day={day}
                isToday={isToday}
                tomorrowLabel={relativeDayLabel(shiftDate(day.date, 1), today)}
                readOnly={readOnly}
                actions={actions}
              />
            </div>
          </div>
        </div>

        <Sheet open={reviewOpen} onOpenChange={setReviewOpen}>
          <SheetContent side="right" className="w-full gap-0 sm:max-w-md">
            <SheetHeader>
              <SheetTitle>
                {closed ? "Day closed" : isToday ? "Close the day" : `Review · ${relativeDayLabel(day.date, today)}`}
              </SheetTitle>
              <SheetDescription>Carry over what&apos;s left, note one thing you learned, plan tomorrow.</SheetDescription>
            </SheetHeader>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
              <EndOfDayCard day={day} readOnly={readOnly} actions={actions} />
            </div>
            {!readOnly && (
              <CloseDayFooter
                day={day}
                nextDayLabel={relativeDayLabel(shiftDate(day.date, 1), today)}
                onCancel={() => setReviewOpen(false)}
                onClose={() => {
                  actions.closeDay();
                  setReviewOpen(false);
                }}
                onReopen={actions.reopenDay}
              />
            )}
          </SheetContent>
        </Sheet>
      </PageShell>
    </TooltipProvider>
  );
}

/**
 * Bottom of the End of day sheet: what closing will do, then Close the day (or,
 * once closed, Reopen day).
 */
function CloseDayFooter({
  day,
  nextDayLabel,
  onCancel,
  onClose,
  onReopen,
}: {
  day: TrackerDay;
  nextDayLabel: string;
  onCancel: () => void;
  onClose: () => void;
  onReopen: () => void;
}) {
  const open = day.tasks.filter((t) => !t.done);
  const moving = open.filter((t) => t.carry).length;
  const staying = open.length - moving;
  const next = nextDayLabel === "Tomorrow" ? "tomorrow" : nextDayLabel;
  const summary = day.closedAt
    ? `Closed. Moved tasks are on ${next}'s list.`
    : [
        moving > 0
          ? `${moving} ${moving === 1 ? "task moves" : "tasks move"} to ${next}`
          : "Nothing moves",
        staying > 0 && `${staying} ${staying === 1 ? "stays" : "stay"} here as not done`,
      ]
        .filter(Boolean)
        .join(", ") + ". The day's tasks become read-only.";

  return (
    <div className="flex flex-wrap items-center gap-2.5 border-t border-border bg-card px-4 py-3.5">
      <p className="min-w-[11rem] flex-1 text-[13px] leading-snug text-muted-foreground">{summary}</p>
      {day.closedAt ? (
        <Button variant="outline" onClick={onReopen}>
          <RotateCcw />
          Reopen day
        </Button>
      ) : (
        <>
          <Button variant="ghost" onClick={onCancel}>
            Not yet
          </Button>
          <Button onClick={onClose}>
            <Moon />
            Close the day
          </Button>
        </>
      )}
    </div>
  );
}

function WrapUpBar({
  isToday,
  readOnly,
  openCount,
  dayIsOver,
  nextDayLabel,
  onOpen,
}: {
  isToday: boolean;
  readOnly: boolean;
  openCount: number;
  /** The window has ended: closing becomes the main button. */
  dayIsOver: boolean;
  nextDayLabel: string;
  onOpen: () => void;
}) {
  return (
    <section className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 pr-1 pb-1 pl-3">
      <p className="min-w-0 text-[13px] text-muted-foreground">
        {!isToday
          ? "What moved on, what you learned and the plan for the next day."
          : openCount > 0
            ? `${openCount} open ${openCount === 1 ? "task" : "tasks"} will move to ${nextDayLabel === "Tomorrow" ? "tomorrow" : nextDayLabel} when you close the day.`
            : "Everything's done. Note one thing you learned as you close the day."}
      </p>
      <div className="flex shrink-0 items-center gap-2">
        {isToday ? (
          // Quiet while there's still time; the main button once the window ends or nothing is left.
          <Button size="sm" variant={dayIsOver || openCount === 0 ? "default" : "ghost"} onClick={onOpen}>
            <Moon />
            Close the day
          </Button>
        ) : (
          <Button size="sm" variant="outline" onClick={onOpen}>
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
                  {isToday ? "Today" : fmt(d, { weekday: "short" })}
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
