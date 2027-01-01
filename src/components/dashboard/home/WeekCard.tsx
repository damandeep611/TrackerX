"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { useDrawIn } from "@/hooks/useDrawIn";
import { useNowMinute } from "@/hooks/useNowMinute";
import { formatHours, splitHours } from "@/lib/insights";
import { hourLines, runningTotal, weekDays, weekSoFar } from "@/lib/overview";
import { shiftDate } from "@/lib/tracker";
import { cn } from "@/lib/utils";
import { ChartCard } from "./ChartCard";
import type { ChartProps } from "./DayRead";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const x = (day: number) => ((day + 0.5) / 7) * 100;

/** This week's hours adding up day by day, over last week's. */
export function WeekCard({ byDate, today, pointed, onPoint, skill }: ChartProps) {
  const nowMinute = useNowMinute();
  const [drawRef, play] = useDrawIn<HTMLDivElement>();
  const thisWeek = weekDays(today);
  const lastWeek = weekDays(shiftDate(today, -7));
  const week = weekSoFar(byDate, today, nowMinute);

  // The pointed day may be lit from another chart, so both weeks count.
  const weekday = pointed === null ? -1 : Math.max(thisWeek.indexOf(pointed), lastWeek.indexOf(pointed));
  const at = weekday < 0 ? null : weekday;

  const skillWeek = skill ? runningTotal(thisWeek.filter((d) => d <= today).map((d) => skill.days[d] ?? 0)) : null;
  const skillLast = skill ? lastWeek.reduce((t, d) => t + (skill.days[d] ?? 0), 0) : 0;

  const lines = hourLines(Math.max(week.minutes, week.lastMinutes, skillWeek?.at(-1) ?? 0));
  const top = lines[lines.length - 1] * 60;
  const y = (minutes: number) => 100 - (minutes / top) * 100;
  const path = (totals: number[]) => `M${totals.map((m, i) => `${x(i)},${y(m)}`).join("L")}`;

  const shown = splitHours(at !== null ? (week.current[at] ?? week.last[at]) : skillWeek ? skillWeek[skillWeek.length - 1] : week.minutes);
  const series = [
    { key: "last", totals: week.last, color: "var(--subtle-foreground)" },
    { key: "this", totals: week.current, color: skill ? "var(--muted-foreground)" : "var(--brand-fill)" },
    ...(skill && skillWeek ? [{ key: "skill", totals: skillWeek, color: skill.color }] : []),
  ];

  return (
    <ChartCard
      title="This week"
      read={
        <Link
          href="/dashboard/tracker?tab=history"
          className="-mr-1 inline-flex items-center gap-0.5 rounded-md px-1 transition-colors hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:outline-none"
        >
          History
          <ChevronRight className="size-3.5" aria-hidden />
        </Link>
      }
    >
      <div className="flex min-h-11 items-end justify-between gap-4">
        <p className="tabular text-[32px] leading-none font-medium text-foreground">
          {shown.value}
          <span className="ml-0.5 font-sans text-sm font-normal text-muted-foreground">{shown.unit}</span>
        </p>
        <p className="text-right text-[13px] leading-snug text-muted-foreground">
          {at !== null ? (
            week.current[at] !== undefined ? (
              <>
                by {DAY_NAMES[at]}
                <br />
                last week <span className="tabular">{formatHours(week.last[at])}</span>
              </>
            ) : (
              `last week by ${DAY_NAMES[at]}`
            )
          ) : skill ? (
            <>
              <span className="text-foreground">{skill.name}</span>
              <br />
              last week <span className="tabular">{formatHours(skillLast)}</span> in all
            </>
          ) : (
            <Comparison minutes={week.minutes} lastByNow={week.lastByNow} lastMinutes={week.lastMinutes} />
          )}
        </p>
      </div>

      <div
        ref={drawRef}
        role="img"
        aria-label={`${formatHours(week.minutes)} so far this week, ${formatHours(week.lastMinutes)} in all last week`}
        className="relative mt-7 mb-7 h-44"
        style={play}
        onPointerLeave={() => onPoint(null)}
      >
        {lines.map((h) => (
          <span key={h} aria-hidden className="absolute inset-x-0 border-t border-border" style={{ top: `${y(h * 60)}%` }}>
            <span className="tabular absolute bottom-0.5 left-0 text-[11px] text-subtle-foreground">{h}h</span>
          </span>
        ))}
        <span aria-hidden className="absolute inset-x-0 bottom-0 border-t border-border-strong" />
        {at !== null && <span aria-hidden className="absolute inset-y-0 w-px bg-muted-foreground" style={{ left: `${x(at)}%` }} />}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden className="tint-in pointer-events-none absolute inset-0 size-full overflow-visible">
          {series.map((s) => (
            <path
              key={s.key}
              d={path(s.totals)}
              fill="none"
              strokeWidth={2.5}
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
              className="transition-[stroke] duration-200"
              style={{ stroke: s.color }}
            />
          ))}
        </svg>
        {series.flatMap((s) => {
          const end = s.totals.length - 1;
          return (at !== null && at < end ? [at, end] : [end]).map((i) => (
            <span
              key={`${s.key}${i}`}
              aria-hidden
              className="pointer-events-none absolute size-2.5 -translate-1/2 rounded-full border-2 border-card"
              style={{ left: `${x(i)}%`, top: `${y(s.totals[i])}%`, background: s.color }}
            />
          ));
        })}
        <div className="absolute -inset-y-2 inset-x-0 flex">
          {DAYS.map((d, i) => (
            <span
              key={d}
              className="relative flex-1"
              // A day still to come reads last week's.
              onPointerEnter={() => onPoint(thisWeek[i] <= today ? thisWeek[i] : lastWeek[i])}
            >
              <span
                aria-hidden
                className={cn(
                  "absolute top-full left-1/2 -translate-x-1/2 text-[11px] transition-colors",
                  thisWeek[i] === today || at === i ? "font-medium text-foreground" : "text-subtle-foreground"
                )}
              >
                {d}
              </span>
            </span>
          ))}
        </div>
      </div>
      <p aria-hidden className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {series.map((s) => (
          <span key={s.key} className="flex min-w-0 items-center gap-1.5">
            <span className="h-0.5 w-3.5 shrink-0 rounded-full" style={{ background: s.color }} />
            <span className="truncate">{s.key === "last" ? "Last week" : s.key === "this" ? "This week" : skill?.name}</span>
          </span>
        ))}
      </p>
    </ChartCard>
  );
}

/** Ahead or behind last week, at the same weekday and time. */
function Comparison({ minutes, lastByNow, lastMinutes }: { minutes: number; lastByNow: number | null; lastMinutes: number }) {
  // The time of day is only known in the browser.
  if (lastByNow === null) return null;
  if (lastMinutes === 0) return "nothing last week";
  const diff = minutes - lastByNow;
  // Early on a Monday there's nothing to compare yet.
  if (minutes === 0 && lastByNow === 0) return <>last week <span className="tabular">{formatHours(lastMinutes)}</span> in all</>;
  return (
    <>
      {Math.abs(diff) < 5 ? (
        <span className="text-foreground">level with</span>
      ) : (
        <span className={diff > 0 ? "text-brand" : "text-warning"}>
          <span className="tabular">{formatHours(Math.abs(diff))}</span> {diff > 0 ? "ahead of" : "behind"}
        </span>
      )}{" "}
      last week
      <br />
      at the same point
    </>
  );
}
