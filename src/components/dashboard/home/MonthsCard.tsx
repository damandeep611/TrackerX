"use client";

import { useDrawIn } from "@/hooks/useDrawIn";
import { formatHours } from "@/lib/insights";
import { monthsGrid, type RecentDays } from "@/lib/overview";
import { cn } from "@/lib/utils";
import { ChartCard } from "./ChartCard";
import { DayRead, dayLabel, type ChartProps } from "./DayRead";

const WEEKDAYS = ["M", "", "W", "", "F", "", "S"];
/** From this many minutes a cell takes the next step: all of a day's work, or one skill's share of it. */
const DAY_STEPS = [1, 120, 240, 360];
const SKILL_STEPS = [1, 30, 60, 120];
/** Share of the colour in each step; 0 = nothing logged. */
const MIX = [0, 28, 52, 76, 100];

/** The last 13 weeks a day at a time, a column per week, beside what came of the plans. */
export function MonthsCard({
  byDate,
  today,
  pointed,
  onPoint,
  skill,
  recent,
  onOpenDay,
}: ChartProps & { recent: RecentDays; onOpenDay: (date: string) => void }) {
  const [drawRef, play, delay] = useDrawIn<HTMLDivElement>();
  const weeks = monthsGrid(today);
  const minutesOn = (date: string) => (skill ? (skill.days[date] ?? 0) : (byDate.get(date)?.actualMinutes ?? 0));
  const worked = weeks.flat().filter((d) => d <= today && minutesOn(d) > 0).length;
  const steps = skill ? SKILL_STEPS : DAY_STEPS;
  const color = skill?.color ?? "var(--brand-fill)";

  return (
    <ChartCard
      title="13 weeks"
      read={
        pointed ? (
          <DayRead date={pointed} day={byDate.get(pointed)} today={today} tasks />
        ) : (
          <>
            {skill && <span className="text-foreground">{skill.name}, </span>}
            <span className="tabular">{worked}</span> {worked === 1 ? "day" : "days"} worked
          </>
        )
      }
    >
      <div className="grid items-center gap-x-8 gap-y-5 @lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <div className="grid grid-cols-[0.875rem_minmax(0,1fr)] gap-x-1.5 gap-y-1">
          <span />
          <div aria-hidden className="grid grid-cols-13 gap-1 text-[11px] text-subtle-foreground">
            {weeks.map((w, i) => (
              <span key={w[0]} className="h-4 overflow-visible whitespace-nowrap">
                {/* The month that starts in this week; the first column only when its month lasts. */}
                {w[0].slice(0, 7) !== weeks[i - 1]?.[0].slice(0, 7) && (i > 0 || weeks[2][0].slice(0, 7) === w[0].slice(0, 7)) ? monthName(w[0]) : ""}
              </span>
            ))}
          </div>
          <div aria-hidden className="grid grid-rows-7 gap-1 text-[11px] leading-none text-subtle-foreground">
            {WEEKDAYS.map((d, i) => (
              <span key={i} className="flex items-center">
                {d}
              </span>
            ))}
          </div>
          <div
            ref={drawRef}
            className="grid grid-cols-13 gap-1"
            style={play}
            onPointerOver={(e) => {
              if (e.pointerType === "touch") return;
              const date = (e.target as HTMLElement).closest<HTMLElement>("[data-day]")?.dataset.day;
              if (date) onPoint(date);
            }}
            onPointerLeave={() => onPoint(null)}
          >
            {weeks.map((w, wi) => (
              <div key={w[0]} className="tint-in grid gap-1" style={delay(wi * 0.045)}>
                {w.map((date) => {
                  const day = byDate.get(date);
                  const future = date > today;
                  const mix = MIX[steps.filter((s) => minutesOn(date) >= s).length];
                  return (
                    <button
                      key={date}
                      type="button"
                      disabled={future || !day}
                      data-day={date}
                      aria-label={dayLabel(date, day)}
                      onClick={() => onOpenDay(date)}
                      className={cn(
                        "aspect-square w-full rounded-[5px] transition-[scale,background-color] duration-200 enabled:cursor-pointer focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:outline-none",
                        future && "border border-dashed border-border-strong/70",
                        date === today && "outline-1 outline-offset-1 outline-foreground/85",
                        date === pointed && !future && "relative z-10 scale-[1.18] shadow-raised"
                      )}
                      style={future ? undefined : { backgroundColor: `color-mix(in oklab, ${color} ${mix}%, var(--surface-3))` }}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-6 @lg:grid-cols-1">
          <Share label="Tasks done" part={recent.done} whole={recent.tasks} empty="No tasks in the 14 days before today">
            {recent.done} of {recent.tasks} in the 14 days before today
          </Share>
          <Share label="Time set aside, used" part={recent.loggedOfAvailable} whole={recent.available} empty="Shows after your first full day with hours set">
            {formatHours(recent.loggedOfAvailable)} of {formatHours(recent.available)} on the same days
          </Share>
        </dl>
      </div>
    </ChartCard>
  );
}

function Share({ label, part, whole, empty, children }: { label: string; part: number; whole: number; empty: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd>
        <p className="tabular my-0.5 text-[28px] leading-tight font-medium text-foreground">
          {whole > 0 ? Math.round((part / whole) * 100) : "–"}
          {whole > 0 && <span className="ml-0.5 font-sans text-sm font-normal text-muted-foreground">%</span>}
        </p>
        <p className="text-xs text-subtle-foreground dark:text-muted-foreground">{whole > 0 ? children : empty}</p>
      </dd>
    </div>
  );
}

const monthName = (key: string) => new Date(`${key}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", timeZone: "UTC" });
