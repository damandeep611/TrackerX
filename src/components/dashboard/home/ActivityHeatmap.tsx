"use client";

import { useState } from "react";
import { CalendarDays } from "lucide-react";
import { Card, CardAction, CardFooter, CardHeader, CardTitle, Well } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatDuration } from "@/lib/duration";
import { formatHours } from "@/lib/insights";
import { formatMaybe, formatShortDate, mondayOf, shiftDate } from "@/lib/tracker";
import { cn } from "@/lib/utils";
import type { TrackerDaySummary } from "@/types/tracker";

/** 13 weeks ≈ 3 months; fits inside TRACKER_HISTORY_DAYS. */
const WEEKS = 13;
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
/** Share of brand mixed into the cell for each hours level. */
const HOUR_MIX = [0, 28, 52, 76, 100];

type Mode = "hours" | "plan";
type PlanLevel = "hit" | "close" | "under" | "noPlan" | "none";

const hourLevel = (minutes: number) =>
  minutes === 0 ? 0 : minutes < 120 ? 1 : minutes < 240 ? 2 : minutes < 360 ? 3 : 4;

/** Logged ÷ the time you said you had. */
function planLevel(d: TrackerDaySummary | undefined): PlanLevel {
  if (!d || d.total === 0) return d?.availableMinutes ? "under" : "none";
  if (!d.availableMinutes) return "noPlan";
  const ratio = d.actualMinutes / d.availableMinutes;
  return ratio >= 0.9 ? "hit" : ratio >= 0.6 ? "close" : "under";
}

const PLAN_CELL: Record<PlanLevel, string> = {
  hit: "bg-success",
  close: "bg-success/45",
  under: "bg-warning-soft ring-1 ring-inset ring-warning/40",
  noPlan: "ring-1 ring-inset ring-border-strong",
  none: "bg-surface-3/70",
};

const PLAN_LEGEND: { level: PlanLevel; label: string }[] = [
  { level: "hit", label: "Hit plan" },
  { level: "close", label: "60%+" },
  { level: "under", label: "Under" },
  { level: "noPlan", label: "No plan set" },
];

/**
 * The last 13 weeks, one column per week (Monday on top). Colour by hours, or
 * by how much of the planned time was logged. Click a day to open it.
 */
export function ActivityHeatmap({
  byDate,
  today,
  onOpenDay,
  className,
}: {
  byDate: Map<string, TrackerDaySummary>;
  today: string;
  onOpenDay: (date: string) => void;
  className?: string;
}) {
  const [mode, setMode] = useState<Mode>("hours");
  const start = shiftDate(mondayOf(today), -(WEEKS - 1) * 7);
  const weeks = Array.from({ length: WEEKS }, (_, w) =>
    Array.from({ length: 7 }, (_, i) => shiftDate(start, w * 7 + i))
  );
  const past = weeks.flat().filter((k) => k <= today);

  // Summary numbers over the window.
  let total = 0;
  let active = 0;
  let run = 0;
  let longest = 0;
  const byWeekday = WEEKDAYS.map(() => ({ minutes: 0, days: 0 }));
  past.forEach((k, i) => {
    const m = byDate.get(k)?.actualMinutes ?? 0;
    total += m;
    if (m > 0) active++;
    run = m > 0 ? run + 1 : 0;
    longest = Math.max(longest, run);
    byWeekday[i % 7].minutes += m;
    byWeekday[i % 7].days++;
  });
  const best = byWeekday.reduce(
    (b, w, i) => {
      const avg = w.days ? w.minutes / w.days : 0;
      return avg > b.avg ? { i, avg } : b;
    },
    { i: -1, avg: 0 }
  );
  const planned = past.filter((k) => byDate.get(k)?.availableMinutes);
  const hit = planned.filter((k) => planLevel(byDate.get(k)) === "hit").length;

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>
          <CalendarDays />
          Last 3 months
        </CardTitle>
        <CardAction>
          <Tabs value={mode} onValueChange={(v) => setMode(v as Mode)}>
            <TabsList className="h-8">
              <TabsTrigger value="hours" className="text-xs">
                Hours
              </TabsTrigger>
              <TabsTrigger value="plan" className="text-xs">
                Plan
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </CardAction>
      </CardHeader>
      <Well className="flex flex-1 flex-col justify-center gap-4 py-4">
        <div className="mx-auto grid w-full max-w-[26rem] grid-cols-[1.75rem_minmax(0,1fr)] gap-x-1.5 gap-y-1">
          <span />
          <div className="grid grid-cols-[repeat(13,minmax(0,1fr))] gap-1 text-[11px] text-subtle-foreground" aria-hidden>
            {weeks.map((w) => (
              <span key={w[0]} className="overflow-visible whitespace-nowrap">
                {Number(w[0].slice(8)) <= 7 ? monthName(w[0]) : ""}
              </span>
            ))}
          </div>
          <div className="grid grid-rows-[repeat(7,minmax(0,1fr))] gap-1 text-[11px] leading-none text-subtle-foreground" aria-hidden>
            {WEEKDAYS.map((d, i) => (
              <span key={d} className="flex items-center">
                {i % 2 === 0 ? d.slice(0, 1) : ""}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-[repeat(13,minmax(0,1fr))] gap-1">
            {weeks.map((w) => (
              <div key={w[0]} className="grid gap-1">
                {w.map((k) => (
                  <DayCell key={k} date={k} day={byDate.get(k)} today={today} mode={mode} onOpen={onOpenDay} />
                ))}
              </div>
            ))}
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-3 border-t border-border/70 pt-3.5 sm:grid-cols-4">
          <Stat label="Logged" value={formatHours(total)} />
          <Stat label="Active days" value={String(active)} />
          <Stat label="Longest streak" value={`${longest}`} unit={longest === 1 ? "day" : "days"} />
          <Stat
            label="Best day"
            value={best.i === -1 ? "—" : WEEKDAYS[best.i]}
            unit={best.i === -1 ? undefined : `${(best.avg / 60).toFixed(1)}h`}
          />
        </dl>
      </Well>
      <CardFooter>
        {mode === "hours" ? (
          <>
            <span>Click a day to open it · today outlined</span>
            <span className="flex items-center gap-1" aria-hidden>
              Less
              {HOUR_MIX.map((p) => (
                <span key={p} className="size-2.5 rounded-[3px]" style={{ background: hourBg(p) }} />
              ))}
              More
            </span>
          </>
        ) : (
          <>
            <span className="tabular">
              {planned.length ? `Hit your plan ${hit} of ${planned.length} days` : "Set time available to see this"}
            </span>
            <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1" aria-hidden>
              {PLAN_LEGEND.map((l) => (
                <span key={l.level} className="flex items-center gap-1">
                  <span className={cn("size-2.5 rounded-[3px]", PLAN_CELL[l.level])} />
                  {l.label}
                </span>
              ))}
            </span>
          </>
        )}
      </CardFooter>
    </Card>
  );
}

function DayCell({
  date,
  day,
  today,
  mode,
  onOpen,
}: {
  date: string;
  day: TrackerDaySummary | undefined;
  today: string;
  mode: Mode;
  onOpen: (date: string) => void;
}) {
  const future = date > today;
  const minutes = day?.actualMinutes ?? 0;
  const level = hourLevel(minutes);
  const label = `${formatShortDate(date)}: ${
    future
      ? "upcoming"
      : day
        ? `${formatMaybe(minutes, "0m")}${day.availableMinutes ? ` of ${formatDuration(day.availableMinutes)}` : ""}, ${day.done}/${day.total} done`
        : "not tracked"
  }`;

  return (
    <button
      type="button"
      disabled={future || !day}
      onClick={() => onOpen(date)}
      title={label}
      aria-label={label}
      className={cn(
        "aspect-square w-full rounded-[4px] transition-[transform,box-shadow] duration-150 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring",
        "enabled:cursor-pointer enabled:hover:scale-110 enabled:hover:shadow-raised",
        future
          ? "border border-dashed border-border-strong/70"
          : mode === "plan"
            ? PLAN_CELL[planLevel(day)]
            : level === 0 && "bg-surface-3/70",
        date === today && "outline-1 outline-offset-1 outline-foreground/85"
      )}
      style={!future && mode === "hours" && level > 0 ? { background: hourBg(HOUR_MIX[level]) } : undefined}
    />
  );
}

function Stat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="min-w-0">
      <dt className="truncate text-[11px] text-muted-foreground">{label}</dt>
      <dd className="tabular mt-0.5 text-[15px] text-foreground">
        {value}
        {unit && <span className="text-xs text-muted-foreground"> {unit}</span>}
      </dd>
    </div>
  );
}

const hourBg = (pct: number) => `color-mix(in oklab, var(--brand) ${pct}%, var(--surface-3))`;

const monthName = (key: string) =>
  new Date(`${key}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", timeZone: "UTC" });
