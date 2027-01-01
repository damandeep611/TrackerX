"use client";

import { useDrawIn } from "@/hooks/useDrawIn";
import { formatHours } from "@/lib/insights";
import { OVERVIEW_DAYS } from "@/lib/overview";
import { dateRange } from "@/lib/tracker";
import { cn } from "@/lib/utils";
import { ChartCard } from "./ChartCard";
import { DayRead, dayLabel, type ChartProps } from "./DayRead";

/** Hours logged on each of the last 14 days, over the time set aside, with the usual day as a line. */
export function DaysCard({
  byDate,
  today,
  pointed,
  onPoint,
  skill,
  average,
  onOpenDay,
}: ChartProps & { average: number | null; onOpenDay: (date: string) => void }) {
  const [drawRef, play, delay] = useDrawIn<HTMLDivElement>();
  const days = dateRange(OVERVIEW_DAYS, today).map((date) => ({ date, day: byDate.get(date), lit: skill?.days[date] ?? 0 }));
  const top = Math.max(60, average ?? 0, ...days.map((d) => Math.max(d.day?.actualMinutes ?? 0, d.day?.availableMinutes ?? 0, d.lit)));
  const pct = (minutes: number) => `${(minutes / top) * 100}%`;
  const here = pointed !== null && days.some((d) => d.date === pointed) ? pointed : null;

  return (
    <ChartCard
      title="Hours per day"
      read={
        here ? (
          <DayRead date={here} day={byDate.get(here)} today={today} />
        ) : skill ? (
          <>
            <span className="text-foreground">{skill.name}</span>, <span className="tabular">{formatHours(days.reduce((t, d) => t + d.lit, 0))}</span> in {OVERVIEW_DAYS} days
          </>
        ) : average ? (
          <>
            average <span className="tabular text-chart-2">{formatHours(average)}</span>
          </>
        ) : null
      }
    >
      <div ref={drawRef} className="relative flex h-48" style={play} onPointerLeave={() => onPoint(null)}>
        {days.map(({ date, day, lit }, i) => (
          <button
            key={date}
            type="button"
            disabled={!day}
            aria-label={dayLabel(date, day)}
            onClick={() => onOpenDay(date)}
            onPointerEnter={(e) => e.pointerType !== "touch" && onPoint(date)}
            className="group/day relative h-full flex-1 rounded-md px-[2px] outline-none enabled:cursor-pointer focus-visible:ring-[3px] focus-visible:ring-ring sm:px-[2.5px]"
          >
            <span aria-hidden className={cn("absolute inset-0 rounded-md transition-colors duration-150", here === date && "bg-foreground/6")} />
            <span className="relative block size-full">
              {!!day?.availableMinutes && (
                <span aria-hidden className="tint-in absolute inset-x-0 bottom-0 rounded-[5px] bg-surface-3" style={{ height: pct(day.availableMinutes) }} />
              )}
              {!!day?.actualMinutes && (
                <span
                  aria-hidden
                  className={cn(
                    "bar-in absolute inset-x-0 bottom-0 min-h-0.5 rounded-[5px] transition-[background-color,height] duration-200",
                    skill
                      ? "bg-foreground/15"
                      : date === today || here === date
                        ? "bg-(--brand-fill)"
                        : "bg-[color-mix(in_oklab,var(--brand-fill)_60%,var(--card))]"
                  )}
                  style={{ height: pct(day.actualMinutes), ...delay(i * 0.03) }}
                />
              )}
              <span
                aria-hidden
                className="absolute inset-x-0 bottom-0 rounded-[5px] transition-[height] duration-300 ease-out"
                style={{ height: pct(lit), background: skill?.color }}
              />
            </span>
          </button>
        ))}
        {!!average && (
          <span aria-hidden className="tint-in pointer-events-none absolute inset-x-0 border-t border-dashed border-chart-2" style={{ bottom: pct(average) }} />
        )}
      </div>
      <div aria-hidden className="mt-2 flex text-center text-[11px] leading-snug">
        {days.map(({ date }) => (
          <span key={date} className={cn("flex-1 transition-colors", date === today || here === date ? "font-medium text-foreground" : "text-subtle-foreground")}>
            {weekday(date)}
            <br />
            <span className="tabular">{Number(date.slice(8))}</span>
          </span>
        ))}
      </div>
    </ChartCard>
  );
}

const weekday = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", { weekday: "narrow", timeZone: "UTC" });
