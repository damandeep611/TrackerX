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
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useDialMode } from "@/hooks/useDialMode";
import { useNowMinute } from "@/hooks/useNowMinute";
import {
  buildClockSegments,
  dayClockNumbers,
  DEFAULT_WINDOW_START,
  fitInWindow,
  fitsTwelveHours,
  formatClock,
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
import { DayClock } from "./DayClock";
import { DurationField } from "./fields";

type DayClockCardProps = {
  day: TrackerDay;
  today: string;
  isToday: boolean;
  isPast: boolean;
  readOnly: boolean;
  actions: TrackerDayActions;
  nextDayLabel: string;
};

type Tile = { label: string; value: string; tone?: "brand" | "success" | "warning"; hint?: string };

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
  const [pref, setPref] = useDialMode();
  const liveNow = useNowMinute();
  const nowMinute = isToday ? liveNow : null;

  const start = day.availableFrom ?? DEFAULT_WINDOW_START;
  const hasWindow = day.availableFrom !== null && day.availableMinutes !== null;
  const segments = buildClockSegments(day.tasks, start, day.availableMinutes, { dayDate: day.date, nowMinute });
  const fits = fitsTwelveHours(start, day.availableMinutes, segments);
  const mode: DialMode = pref === "12h" && fits ? "12h" : "24h";
  const numbers = dayClockNumbers(day, nowMinute);

  const doneCount = day.tasks.filter((t) => t.done).length;
  const totalCount = day.tasks.length;
  const carriedCount = day.tasks.filter((t) => !t.done && t.carry).length;

  const loggedText = formatDuration(numbers.logged) || "0m";
  const live = isToday && !day.closedAt;

  // Fits: how many Up next tasks still fit before the window ends (the same count as the line in Up next).
  const current = day.tasks.find((t) => t.id === day.currentTaskId && !t.done) ?? null;
  const upNext = day.tasks.filter((t) => !t.done && t !== current);
  const fit = live && nowMinute !== null ? fitInWindow(day, current, upNext, nowMinute) : null;

  const tiles: Tile[] = live
    ? [
        { label: "Now", value: nowMinute !== null ? formatClock(nowMinute, mode) : "—" },
        {
          label: "Left",
          value: numbers.windowLeft !== null ? formatMaybe(numbers.windowLeft, "0m") : "—",
          tone: "brand",
          hint: hasWindow ? `Until ${formatClock(start + (day.availableMinutes ?? 0), mode)}` : "No window set",
        },
        { label: "Logged", value: loggedText, tone: "success" },
        fit && upNext.length > 0
          ? {
              label: "Fits",
              value: `${fit.count} of ${upNext.length}`,
              tone: fit.count < upNext.length ? "warning" : undefined,
              hint: `${fit.count} of the ${upNext.length} tasks in Up next fit before your window ends`,
            }
          : { label: "Fits", value: "—", hint: hasWindow ? "Nothing left in Up next" : "No window set" },
      ]
    : [
        { label: "Logged", value: formatMaybe(numbers.logged), tone: numbers.logged > 0 ? "success" : undefined },
        { label: "Planned", value: formatMaybe(numbers.planned) },
        { label: "Available", value: formatMaybe(day.availableMinutes) },
        { label: "Done", value: `${doneCount}/${totalCount}` },
      ];

  const windowButtonText =
    day.availableFrom !== null && day.availableMinutes !== null
      ? `${formatClock(day.availableFrom, mode)} → ${formatClock(day.availableFrom + day.availableMinutes, mode)}`
      : day.availableMinutes !== null
        ? formatDuration(day.availableMinutes)
        : "Set your window";

  const ariaLabel = [
    `${loggedText} logged`,
    day.availableMinutes
      ? hasWindow
        ? `in a ${formatDuration(day.availableMinutes)} window from ${formatClock(start, mode)} to ${formatClock(start + day.availableMinutes, mode)}`
        : `of ${formatDuration(day.availableMinutes)} available`
      : null,
    nowMinute !== null && !isPast ? `now ${formatClock(nowMinute, mode)}` : null,
  ]
    .filter(Boolean)
    .join(", ");

  const btn12h = (
    <button
      type="button"
      disabled={!fits}
      aria-pressed={mode === "12h"}
      aria-label="Show 12-hour dial"
      onClick={() => setPref("12h")}
      className={cn(
        "tabular rounded-md px-1.5 py-0.5 text-[11px] transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40",
        mode === "12h"
          ? "bg-surface-3 text-foreground"
          : "text-muted-foreground enabled:hover:text-foreground"
      )}
    >
      12h
    </button>
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>{isToday ? "Your day" : relativeDayLabel(day.date, today)}</CardTitle>
        {!readOnly && (
          <CardAction>
            <Button
              variant="ghost"
              size="xs"
              className="tabular text-muted-foreground"
              onClick={() => setDialogOpen(true)}
            >
              <span>{windowButtonText}</span>
              <Pencil className="size-3" aria-hidden />
            </Button>
          </CardAction>
        )}
      </CardHeader>

      <Well className="relative p-4">
        <div
          role="group"
          aria-label="Dial"
          className="absolute top-3 right-3 z-10 flex items-center rounded-lg border border-border bg-card p-0.5"
        >
          <button
            type="button"
            aria-pressed={mode === "24h"}
            aria-label="Show 24-hour dial"
            onClick={() => setPref("24h")}
            className={cn(
              "tabular rounded-md px-1.5 py-0.5 text-[11px] transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring",
              mode === "24h"
                ? "bg-surface-3 text-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            24h
          </button>
          {fits ? (
            btn12h
          ) : (
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="inline-flex">{btn12h}</span>
              </TooltipTrigger>
              <TooltipContent>
                Your day is longer than 12 hours, so the dial shows 24 hours.
              </TooltipContent>
            </Tooltip>
          )}
        </div>

        <div className="-mx-2 flex justify-center pt-2">
          <DayClock
            segments={segments}
            start={start}
            available={day.availableMinutes}
            hasWindow={hasWindow}
            nowMinute={nowMinute}
            isPast={isPast}
            mode={mode}
            ariaLabel={ariaLabel}
          />
        </div>

        <dl className="mt-3 grid grid-cols-4 gap-1.5">
          {tiles.map((t) => (
            <div key={t.label} title={t.hint} className="flex min-w-0 flex-col gap-0.5 rounded-lg bg-surface-3/60 px-2 py-1.5">
              <dt className="text-[11px] text-muted-foreground">{t.label}</dt>
              <dd
                className={cn(
                  "tabular truncate text-[13.5px] font-semibold",
                  t.tone === "brand" && "text-brand",
                  t.tone === "success" && "text-success",
                  t.tone === "warning" && "text-warning",
                  !t.tone && "text-foreground"
                )}
              >
                {t.value}
              </dd>
            </div>
          ))}
        </dl>

        <div className="mt-3 flex flex-col items-center gap-2 text-center empty:hidden">
          {live &&
            (hasWindow
              ? numbers.overBy !== null && (
                  <span
                    className={cn(
                      "tabular rounded-full px-2.5 py-0.5 text-xs font-medium",
                      numbers.overBy <= 0 ? "bg-success-soft text-success" : "bg-warning-soft text-warning"
                    )}
                  >
                    {numbers.overBy <= 0
                      ? `${formatMaybe(numbers.workLeft, "0m")} of work fits · ${numbers.overBy === 0 ? "0m" : formatDuration(-numbers.overBy)} spare`
                      : `${formatDuration(numbers.overBy)} more work than your window`}
                  </span>
                )
              : !readOnly && (
                  <Button variant="outline" size="sm" onClick={() => setDialogOpen(true)}>
                    Set your window
                  </Button>
                ))}

          {isPast && (
            <>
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
            </>
          )}
        </div>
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
