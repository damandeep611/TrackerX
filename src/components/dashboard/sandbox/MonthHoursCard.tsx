"use client";

import { useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardFooter, CardHeader, CardTitle, Well } from "@/components/ui/card";
import { formatHours } from "@/lib/insights";
import type { Marker } from "@/lib/milestones";
import { cn } from "@/lib/utils";
import type { SandboxLog } from "@/types/sandbox";
import { at, useEntrance } from "./entrance";

type MonthHoursCardProps = {
  logs: SandboxLog[];
  today: string;
  createdAt: string;
  markers: Marker[];
  /** The day whose sessions are shown next to the calendar. */
  selected: string | null;
  onSelect: (date: string) => void;
  /** The month shown, "YYYY-MM". */
  month: string;
  onMonth: (month: string) => void;
};

const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];
const round1 = (n: number) => Math.round(n * 10) / 10;

function shiftMonth(ym: string, delta: number): string {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function formatTooltipDate(dateKey: string): string {
  return new Date(`${dateKey}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

export function MonthHoursCard({ logs, today, createdAt, markers, selected, onSelect, month, onMonth }: MonthHoursCardProps) {
  const minMonth = createdAt.slice(0, 7);
  const maxMonth = today.slice(0, 7);
  const playing = useEntrance(0);
  // Which side the next month slides in from; 0 before any was picked.
  const [slide, setSlide] = useState(0);
  const go = (delta: number) => {
    setSlide(delta);
    onMonth(shiftMonth(month, delta));
  };

  const { dayMinutes, monthTotal, loggedDays, maxMinutes } = useMemo(() => {
    const map = new Map<string, number>();
    let total = 0;
    for (const log of logs) {
      if (!log.date.startsWith(month)) continue;
      map.set(log.date, (map.get(log.date) ?? 0) + log.minutes);
      total += log.minutes;
    }
    let max = 0;
    let count = 0;
    for (const m of map.values()) {
      if (m > 0) count++;
      if (m > max) max = m;
    }
    return { dayMinutes: map, monthTotal: total, loggedDays: count, maxMinutes: Math.max(max, 1) };
  }, [logs, month]);

  const milestoneDates = useMemo(() => {
    const sortedLogs = [...logs].sort(
      (a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt)
    );
    const sortedMarkers = [...markers].sort((a, b) => a.hourMark - b.hourMark);
    const dates = new Set<string>();
    let running = 0;
    let idx = 0;
    for (const log of sortedLogs) {
      running += log.minutes;
      while (idx < sortedMarkers.length && running >= sortedMarkers[idx].hourMark * 60) {
        dates.add(log.date);
        idx++;
      }
      if (idx >= sortedMarkers.length) break;
    }
    return dates;
  }, [logs, markers]);

  const [year, monthNum] = month.split("-").map(Number);
  const monthLabel = new Date(Date.UTC(year, monthNum - 1, 1)).toLocaleDateString("en-GB", {
    month: "long",
    timeZone: "UTC",
  });
  const firstDow = (new Date(Date.UTC(year, monthNum - 1, 1)).getUTCDay() + 6) % 7;
  const daysInMonth = new Date(Date.UTC(year, monthNum, 0)).getUTCDate();

  const cells = Array.from({ length: daysInMonth }, (_, i) => {
    const dayNum = i + 1;
    const dateKey = `${month}-${String(dayNum).padStart(2, "0")}`;
    const minutes = dayMinutes.get(dateKey) ?? 0;
    return {
      dayNum,
      dateKey,
      minutes,
      isToday: dateKey === today,
      isFuture: dateKey > today,
      isMilestone: milestoneDates.has(dateKey),
    };
  });
  const hasMilestoneThisMonth = cells.some((c) => c.isMilestone);

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <CalendarDays />
          <span>{monthLabel}</span>
          <span className="tabular font-normal text-muted-foreground">
            {formatHours(monthTotal)}
          </span>
        </CardTitle>
        <CardAction>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Previous month"
            disabled={month <= minMonth}
            onClick={() => go(-1)}
          >
            <ChevronLeft />
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Next month"
            disabled={month >= maxMonth}
            onClick={() => go(1)}
          >
            <ChevronRight />
          </Button>
        </CardAction>
      </CardHeader>

      <Well className="p-3">
        <div className="mb-1.5 grid grid-cols-7 gap-1.5">
          {WEEKDAYS.map((d, i) => (
            <span key={i} className="text-center text-[11px] text-subtle-foreground">
              {d}
            </span>
          ))}
        </div>

        <div
          key={month}
          className={cn(
            "grid grid-cols-7 gap-1.5",
            slide !== 0 && "animate-in duration-300 fade-in",
            slide < 0 && "slide-in-from-left-4",
            slide > 0 && "slide-in-from-right-4"
          )}
        >
          {Array.from({ length: firstDow }, (_, i) => (
            <div key={`empty-${i}`} />
          ))}

          {cells.map((cell) => {
            const hasMinutes = cell.minutes > 0;
            const fillPct = hasMinutes ? 18 + 46 * (cell.minutes / maxMinutes) : 0;
            const hoursValue = round1(cell.minutes / 60);
            const hoursText = Number.isInteger(hoursValue)
              ? String(hoursValue)
              : hoursValue.toFixed(1);
            const tooltip = hasMinutes
              ? `${formatTooltipDate(cell.dateKey)} · ${formatHours(cell.minutes)}`
              : formatTooltipDate(cell.dateKey);

            return (
              <button
                // Today's cell pops in again when its time changes.
                key={cell.isToday && !playing ? `${cell.dateKey}-${cell.minutes}` : cell.dateKey}
                type="button"
                title={tooltip}
                aria-label={tooltip}
                aria-pressed={cell.dateKey === selected}
                disabled={!hasMinutes}
                onClick={() => onSelect(cell.dateKey)}
                className={cn(
                  playing && slide === 0 ? "tint-in" : cell.isToday && hasMinutes && slide === 0 && "animate-in duration-500 zoom-in-75",
                  "relative flex h-11 flex-col justify-between rounded-lg p-1.5 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring disabled:cursor-default",
                  hasMinutes && "transition-[filter,scale] hover:brightness-110 active:scale-95",
                  hasMinutes
                    ? "text-foreground"
                    : cell.isFuture
                      ? "border border-border bg-transparent text-subtle-foreground"
                      : "border border-border bg-surface-3 text-muted-foreground",
                  cell.isToday && "ring-[1.5px] ring-foreground",
                  cell.dateKey === selected && "ring-2 ring-brand ring-offset-2 ring-offset-surface-2"
                )}
                style={{
                  ...at(0.15 + cell.dayNum * 0.018),
                  ...(hasMinutes && { background: `color-mix(in oklch, var(--brand-fill) calc(${fillPct}% * var(--cell-mix)), transparent)` }),
                }}
              >
                <span className="tabular text-[11px] leading-none">{cell.dayNum}</span>
                {cell.isMilestone && (
                  <span
                    aria-hidden
                    className="absolute top-2 right-1.5 size-1.5 rotate-45 rounded-[1px] bg-warning"
                  />
                )}
                {hasMinutes ? (
                  <span className="tabular self-end text-[11px] leading-none">{hoursText}</span>
                ) : !cell.isFuture ? (
                  <span className="self-end text-[11px] leading-none text-subtle-foreground">·</span>
                ) : null}
              </button>
            );
          })}
        </div>
      </Well>

      <CardFooter>
        <span>
          {loggedDays} {loggedDays === 1 ? "day" : "days"} logged
        </span>
        {hasMilestoneThisMonth && (
          <span className="inline-flex items-center gap-1.5">
            <span className="size-1.5 rotate-45 rounded-[1px] bg-warning" aria-hidden />
            stretch finished
          </span>
        )}
      </CardFooter>
    </Card>
  );
}
