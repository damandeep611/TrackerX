"use client";

import { useState } from "react";
import { Minus, Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardHeader, CardTitle, Well } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RollingText } from "@/components/ui/metric";
import { useDialMode } from "@/hooks/useDialMode";
import { useNowMinute } from "@/hooks/useNowMinute";
import {
  buildClockSegments,
  dayClockNumbers,
  DEFAULT_WINDOW_START,
  fitsTwelveHours,
  formatClock,
  planAhead,
  type ClockSegment,
  type DialMode,
} from "@/lib/day-clock";
import { formatDuration } from "@/lib/duration";
import { formatMaybe, relativeDayLabel } from "@/lib/tracker";
import { cn } from "@/lib/utils";
import {
  MAX_AVAILABLE_MINUTES,
  type TrackerDay,
  type TrackerDayActions,
} from "@/types/tracker";
import { DayClock, DialLegend } from "./DayClock";
import { DurationField } from "./fields";
import { useFocusedTask } from "./task-focus";
import { WorkSentence, WorkTicks } from "./Ticks";

type DayClockCardProps = {
  day: TrackerDay;
  today: string;
  isToday: boolean;
  isPast: boolean;
  readOnly: boolean;
  actions: TrackerDayActions;
  nextDayLabel: string;
};

type Tile = { label: string; value: string; tone?: "success" };

const PRESETS = [4, 6, 8, 10];
const STEP = 30;
const RULER_MINUTES = 12 * 60;

function nowRoundedDown5(): number {
  const d = new Date();
  const m = d.getHours() * 60 + d.getMinutes();
  return Math.floor(m / 5) * 5;
}

function parseTimeInput(value: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return hh * 60 + mm;
}

export function DayClockCard({
  day,
  today,
  isToday,
  isPast,
  readOnly,
  actions,
  nextDayLabel,
}: DayClockCardProps) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [timeMode] = useDialMode();
  const liveNow = useNowMinute();
  const focusedId = useFocusedTask();
  const nowMinute = isToday ? liveNow : null;

  const start = day.availableFrom ?? DEFAULT_WINDOW_START;
  const hasWindow = day.availableFrom !== null && day.availableMinutes !== null;
  const segments = buildClockSegments(day.tasks, start, day.availableMinutes, { dayDate: day.date, nowMinute });
  // Times read as chosen in Settings; the dial itself needs 24 hours when the day is longer than 12.
  const mode: DialMode = timeMode === "12h" && fitsTwelveHours(start, day.availableMinutes, segments) ? "12h" : "24h";
  const numbers = dayClockNumbers(day);

  const doneCount = day.tasks.filter((t) => t.done).length;
  const totalCount = day.tasks.length;
  const carriedCount = day.tasks.filter((t) => !t.done && t.carry).length;

  const loggedText = formatDuration(numbers.logged) || "0m";
  const live = isToday && !day.closedAt;

  const current = day.tasks.find((t) => t.id === day.currentTaskId && !t.done) ?? null;
  const plan =
    live && nowMinute !== null
      ? planAhead(day, current, day.tasks.filter((t) => !t.done && t !== current), nowMinute)
      : null;

  const tiles: Tile[] = [
    { label: "Logged", value: formatMaybe(numbers.logged), tone: numbers.logged > 0 ? "success" : undefined },
    { label: "Planned", value: formatMaybe(numbers.planned) },
    { label: "Available", value: formatMaybe(day.availableMinutes) },
    { label: "Done", value: `${doneCount}/${totalCount}` },
  ];

  const windowText = hasWindow
    ? `${formatClock(start, timeMode)} to ${formatClock(start + (day.availableMinutes ?? 0), timeMode)}`
    : day.availableMinutes !== null
      ? formatDuration(day.availableMinutes)
      : "Set your window";

  const ariaLabel = [
    `${loggedText} logged`,
    day.availableMinutes ? (hasWindow ? `window ${windowText}` : `of ${formatDuration(day.availableMinutes)} available`) : null,
    nowMinute !== null && !isPast ? `now ${formatClock(nowMinute, timeMode)}` : null,
  ]
    .filter(Boolean)
    .join(", ");

  const focused = focusedId ? day.tasks.findIndex((t) => t.id === focusedId) : -1;
  const focusedTimes = focused < 0 ? "" : taskTimes(segments.filter((s) => s.task === focused), timeMode);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{isToday ? "Your day" : relativeDayLabel(day.date, today)}</CardTitle>
        {/* Without a window, today has its own button further down. */}
        {(hasWindow || (!readOnly && !live)) && (
          <CardAction>
            {readOnly ? (
              <span className="tabular px-2 text-xs text-muted-foreground">{windowText}</span>
            ) : (
              <Button
                variant="ghost"
                size="xs"
                className="tabular text-muted-foreground"
                aria-label={hasWindow ? `Your window, ${windowText}. Change` : undefined}
                onClick={() => setDialogOpen(true)}
              >
                <span>{windowText}</span>
                <Pencil className="size-3" aria-hidden />
              </Button>
            )}
          </CardAction>
        )}
      </CardHeader>

      <Well className="p-4">
        <div className="flex justify-center">
          <DayClock
            segments={segments}
            start={start}
            available={day.availableMinutes}
            hasWindow={hasWindow}
            nowMinute={nowMinute}
            isPast={isPast}
            mode={mode}
            timeMode={timeMode}
            taskIds={day.tasks.map((t) => t.id)}
            focusedId={focusedId}
            ariaLabel={ariaLabel}
          />
        </div>

        {/* The legend, or the task being pointed at and when. Fixed height, so nothing below moves. */}
        <div className="mt-1.5 flex h-10 items-center justify-center text-center">
          {focusedTimes ? (
            <p className="min-w-0 text-xs leading-[1.45]">
              <span className="block truncate font-medium text-foreground">{day.tasks[focused].title}</span>
              <span className="tabular block truncate text-muted-foreground">{focusedTimes}</span>
            </p>
          ) : (
            <DialLegend hasOver={segments.some((s) => s.over)} />
          )}
        </div>

        {live ? (
          <div className="mt-2 border-t border-border pt-3">
            <dl className="flex items-start justify-between gap-3">
              <Figure label="of work left" value={formatMaybe(plan?.workLeft ?? 0, "0m")} />
              {plan?.timeLeft != null ? (
                <Figure
                  end
                  label={`until ${formatClock(plan.windowEnd ?? 0, timeMode)}`}
                  value={formatMaybe(plan.timeLeft, "0m")}
                />
              ) : (
                <Figure end label="logged" value={loggedText} />
              )}
            </dl>
            {!plan ? (
              // The browser's clock isn't known on the first paint; keep the room.
              <div className="h-[104px]" aria-hidden />
            ) : (
              <>
                <div className="mt-2">
                  <WorkTicks plan={plan} currentId={current?.id ?? null} mode={timeMode} focusedId={focusedId} />
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <WorkSentence plan={plan} mode={timeMode} />
                  {!hasWindow && !readOnly && (
                    <Button variant="outline" size="sm" onClick={() => setDialogOpen(true)}>
                      Set your window
                    </Button>
                  )}
                </div>
              </>
            )}
          </div>
        ) : (
          <dl className="mt-2 grid grid-cols-4 gap-1.5">
            {tiles.map((t) => (
              <div key={t.label} className="flex min-w-0 flex-col gap-0.5 rounded-lg bg-surface-3/60 px-2 py-1.5">
                <dt className="text-[11px] text-muted-foreground">{t.label}</dt>
                <dd
                  className={cn(
                    "tabular truncate text-[13.5px] font-semibold",
                    t.tone === "success" ? "text-success" : "text-foreground"
                  )}
                >
                  {t.value}
                </dd>
              </div>
            ))}
          </dl>
        )}

        {isPast && (
          <div className="mt-3 flex flex-col items-center gap-2 text-center empty:hidden">
            {day.availableMinutes ? (
              <p className="text-sm text-muted-foreground">
                <span className="tabular text-foreground">
                  {Math.round((numbers.logged / day.availableMinutes) * 100)}%
                </span>{" "}
                of your window used
              </p>
            ) : null}
            {carriedCount > 0 && (
              <span className="rounded-full bg-warning-soft px-2.5 py-0.5 text-xs font-medium text-warning">
                {carriedCount} {carriedCount === 1 ? "task" : "tasks"} carried to {nextDayLabel}
              </span>
            )}
          </div>
        )}
      </Well>

      {dialogOpen && (
        <WindowDialog
          initialFrom={day.availableFrom ?? nowRoundedDown5()}
          initialAvailable={day.availableMinutes}
          onClose={() => setDialogOpen(false)}
          onSave={(patch) => {
            actions.updateDay(patch);
            setDialogOpen(false);
          }}
        />
      )}
    </Card>
  );
}

function Figure({ label, value, end = false }: { label: string; value: string; end?: boolean }) {
  return (
    <div className={cn("flex min-w-0 flex-col-reverse", end && "items-end text-right")}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={cn("tabular text-[22px] leading-tight font-medium", end ? "text-muted-foreground" : "text-foreground")}>
        <RollingText value={value} />
      </dd>
    </div>
  );
}

/** "11:00 am to 11:40 am, then 2:50 pm to 4:40 pm": where a task was logged and where it's planned. */
function taskTimes(segments: ClockSegment[], mode: DialMode): string {
  const range = (kind: ClockSegment["kind"]) => {
    const list = segments.filter((s) => s.kind === kind);
    return list.length > 0 ? ([list[0].from, list[list.length - 1].to] as const) : null;
  };
  const text = (r: readonly [number, number]) => {
    const [a, b] = [formatClock(r[0], mode), formatClock(r[1], mode)];
    // "11:00 to 11:40 am": the first am/pm goes when both share it.
    return `${a.slice(-2) === b.slice(-2) && mode === "12h" ? a.slice(0, -3) : a} to ${b}`;
  };
  const logged = range("logged");
  const planned = range("planned");
  if (logged && planned) return `${text(logged)}, then ${text(planned)}`;
  if (logged) return `logged ${text(logged)}`;
  return planned ? `planned ${text(planned)}` : "";
}

function WindowDialog({
  initialFrom,
  initialAvailable,
  onClose,
  onSave,
}: {
  initialFrom: number;
  initialAvailable: number | null;
  onClose: () => void;
  onSave: (patch: { availableFrom: number | null; availableMinutes: number | null }) => void;
}) {
  const [startStr, setStartStr] = useState(() => formatClock(initialFrom));
  const [available, setAvailable] = useState<number | null>(initialAvailable);

  const value = available ?? 0;
  const setStep = (m: number) => setAvailable(Math.min(Math.max(m, STEP), MAX_AVAILABLE_MINUTES));
  const ticks = RULER_MINUTES / STEP + 1;
  const marker = Math.min(value, RULER_MINUTES) / RULER_MINUTES;

  const handleSave = () => {
    const parsedStart = parseTimeInput(startStr) ?? initialFrom;
    onSave({
      availableFrom: available !== null ? parsedStart : null,
      availableMinutes: available,
    });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Your window</DialogTitle>
        </DialogHeader>

        <div className="grid gap-5">
          <div className="grid gap-1.5">
            <Label htmlFor="window-start-time">Start</Label>
            <Input
              id="window-start-time"
              type="time"
              step={300}
              value={startStr}
              onChange={(e) => setStartStr(e.target.value)}
              className="tabular w-36"
            />
          </div>

          <div className="grid gap-2">
            <Label>Available</Label>
            <div className="flex items-center justify-between px-2 pt-1">
              <Button
                type="button"
                variant="secondary"
                size="icon"
                className="size-11 rounded-full bg-surface-3 hover:bg-border-strong"
                aria-label="30 minutes less"
                disabled={value <= STEP}
                onClick={() => setStep(value - STEP)}
              >
                <Minus />
              </Button>
              <DurationField
                value={available}
                onCommit={setAvailable}
                max={MAX_AVAILABLE_MINUTES}
                placeholder="—"
                aria-label="Available time"
                className="h-14 w-40 text-center text-[40px] leading-none font-medium tracking-tight"
              />
              <Button
                type="button"
                variant="secondary"
                size="icon"
                className="size-11 rounded-full bg-surface-3 hover:bg-border-strong"
                aria-label="30 minutes more"
                disabled={value >= MAX_AVAILABLE_MINUTES}
                onClick={() => setStep(value + STEP)}
              >
                <Plus />
              </Button>
            </div>

            <div aria-hidden className="relative mx-3 mt-1 flex h-6 items-center justify-between">
              {Array.from({ length: ticks }, (_, i) => (
                <span
                  key={i}
                  className={cn("w-px bg-border-strong", i % 4 === 0 ? "h-4" : "h-2.5")}
                />
              ))}
              {available !== null && (
                <span
                  className="absolute top-0 h-6 w-0.5 -translate-x-1/2 rounded-full bg-success transition-[left] duration-300"
                  style={{ left: `${marker * 100}%` }}
                />
              )}
            </div>

            <div className="grid grid-cols-4 gap-1.5 pt-2">
              {PRESETS.map((h) => {
                const active = available === h * 60;
                return (
                  <button
                    key={h}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setAvailable(h * 60)}
                    className={cn(
                      "tabular h-9 rounded-full text-sm transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring",
                      active
                        ? "bg-foreground text-background"
                        : "bg-surface-3 text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {h}h
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onSave({ availableFrom: null, availableMinutes: null })}
            className="sm:mr-auto"
          >
            Clear
          </Button>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" variant="brand" onClick={handleSave}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
