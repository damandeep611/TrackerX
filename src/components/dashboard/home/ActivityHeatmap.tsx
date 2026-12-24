"use client";

import { useState, type ComponentProps, type PointerEvent, type ReactNode } from "react";
import { CalendarDays } from "lucide-react";
import { Card, CardAction, CardFooter, CardHeader, CardTitle, Well } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useDrawIn } from "@/hooks/useDrawIn";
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
/** What a legend swatch or "Best day" picks out of the grid. */
type Spot = { level: number | PlanLevel } | { weekday: number };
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
 * by how much of the planned time was logged. Click a day to open it; the line
 * at the foot reads the day pointed at, here or in Hours per day.
 */
export function ActivityHeatmap({
  byDate,
  today,
  pointed,
  onPoint,
  onOpenDay,
  className,
}: {
  byDate: Map<string, TrackerDaySummary>;
  today: string;
  pointed: string | null;
  onPoint: (date: string | null) => void;
  onOpenDay: (date: string) => void;
  className?: string;
}) {
  const [mode, setMode] = useState<Mode>("hours");
  const [spot, setSpot] = useState<Spot | null>(null);
  const [drawRef, play, delay] = useDrawIn<HTMLDivElement>();
  const spotOn = (s: Spot) => ({
    onPointerEnter: (e: PointerEvent) => e.pointerType !== "touch" && setSpot(s),
    onPointerLeave: () => setSpot(null),
  });
  const inSpot = (k: string, i: number) =>
    !spot ||
    ("weekday" in spot
      ? spot.weekday === i
      : k <= today &&
        spot.level === (mode === "hours" ? hourLevel(byDate.get(k)?.actualMinutes ?? 0) : planLevel(byDate.get(k))));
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
            <TabsList glide className="h-8">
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
          <div
            ref={drawRef}
            className="grid grid-cols-[repeat(13,minmax(0,1fr))] gap-1"
            style={play}
            onPointerOver={(e) => {
              if (e.pointerType !== "touch")
                onPoint((e.target as HTMLElement).closest<HTMLElement>("[data-day]")?.dataset.day ?? null);
            }}
            onPointerLeave={() => onPoint(null)}
          >
            {weeks.map((w, wi) => (
              <div key={w[0]} className="tint-in grid gap-1" style={delay(wi * 0.045)}>
                {w.map((k, i) => (
                  <DayCell
                    key={k}
                    date={k}
                    day={byDate.get(k)}
                    today={today}
                    mode={mode}
                    lit={k === pointed}
                    dim={!inSpot(k, i)}
                    // Hours ⇄ Plan recolours week by week.
                    recolourDelay={wi * 18}
                    onOpen={onOpenDay}
                  />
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
            {...(best.i === -1 ? {} : spotOn({ weekday: best.i }))}
          />
        </dl>
      </Well>
      <CardFooter>
        {mode === "hours" ? (
          <>
            <FootLine day={pointed} byDate={byDate} today={today}>
              Click a day to open it · today outlined
            </FootLine>
            <span className="flex shrink-0 items-center" aria-hidden>
              <span className="mr-0.5">Less</span>
              {HOUR_MIX.map((p, level) => (
                <span key={p} className="group/swatch p-0.5" {...spotOn({ level })}>
                  <span
                    className="block size-2.5 rounded-[3px] transition-transform group-hover/swatch:scale-125"
                    style={{ background: hourBg(p) }}
                  />
                </span>
              ))}
              <span className="ml-0.5">More</span>
            </span>
          </>
        ) : (
          <>
            <FootLine day={pointed} byDate={byDate} today={today}>
              {planned.length ? `Hit your plan ${hit} of ${planned.length} days` : "Set time available to see this"}
            </FootLine>
            <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1" aria-hidden>
              {PLAN_LEGEND.map((l) => (
                <span
                  key={l.level}
                  className="flex items-center gap-1 transition-colors hover:text-foreground"
                  {...spotOn({ level: l.level })}
                >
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

/** The day pointed at, or the card's usual footer text. */
function FootLine({
  day,
  byDate,
  today,
  children,
}: {
  day: string | null;
  byDate: Map<string, TrackerDaySummary>;
  today: string;
  children: ReactNode;
}) {
  return (
    <span className={cn("min-w-0", day && "text-foreground")}>
      {day ? dayLabel(day, byDate.get(day), today) : children}
    </span>
  );
}

const dayLabel = (date: string, day: TrackerDaySummary | undefined, today: string) =>
  `${formatShortDate(date)}: ${
    date > today
      ? "upcoming"
      : day
        ? `${formatMaybe(day.actualMinutes, "0m")}${day.availableMinutes ? ` of ${formatDuration(day.availableMinutes)}` : ""}, ${day.done}/${day.total} done`
        : "not tracked"
  }`;

function DayCell({
  date,
  day,
  today,
  mode,
  lit,
  dim,
  recolourDelay,
  onOpen,
}: {
  date: string;
  day: TrackerDaySummary | undefined;
  today: string;
  mode: Mode;
  lit: boolean;
  dim: boolean;
  recolourDelay: number;
  onOpen: (date: string) => void;
}) {
  const future = date > today;
  const minutes = day?.actualMinutes ?? 0;
  const level = hourLevel(minutes);

  return (
    <button
      type="button"
      disabled={future || !day}
      onClick={() => onOpen(date)}
      data-day={date}
      aria-label={dayLabel(date, day, today)}
      className={cn(
        "aspect-square w-full rounded-[4px] transition-[scale,box-shadow,opacity,background-color] duration-200 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring",
        "enabled:cursor-pointer",
        lit && !!day && "relative z-10 scale-[1.18] shadow-raised",
        dim && "opacity-20",
        future
          ? "border border-dashed border-border-strong/70"
          : mode === "plan"
            ? PLAN_CELL[planLevel(day)]
            : level === 0 && "bg-surface-3/70",
        date === today && "outline-1 outline-offset-1 outline-foreground/85"
      )}
      style={{
        transitionDelay: `0ms, 0ms, 0ms, ${recolourDelay}ms`,
        ...(!future && mode === "hours" && level > 0 && { backgroundColor: hourBg(HOUR_MIX[level]) }),
      }}
    />
  );
}

function Stat({
  label,
  value,
  unit,
  ...pointer
}: { label: string; value: string; unit?: string } & Pick<ComponentProps<"div">, "onPointerEnter" | "onPointerLeave">) {
  return (
    <div className="min-w-0" {...pointer}>
      <dt className="truncate text-[11px] text-muted-foreground">{label}</dt>
      <dd className="tabular mt-0.5 text-[15px] text-foreground">
        {value}
        {unit && <span className="text-xs text-muted-foreground"> {unit}</span>}
      </dd>
    </div>
  );
}

const hourBg = (pct: number) => `color-mix(in oklab, var(--brand-fill) ${pct}%, var(--surface-3))`;

const monthName = (key: string) =>
  new Date(`${key}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", timeZone: "UTC" });
