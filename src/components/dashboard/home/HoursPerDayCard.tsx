"use client";

import { useMemo } from "react";
import { useReducedMotion } from "motion/react";
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, XAxis, YAxis } from "recharts";
import { BarChart3 } from "lucide-react";
import { Card, CardAction, CardFooter, CardHeader, CardTitle, Well } from "@/components/ui/card";
import { ChartContainer, ChartTooltip, type ChartConfig } from "@/components/ui/chart";
import { formatDuration } from "@/lib/duration";
import { formatHours } from "@/lib/insights";
import { dateRange, formatMaybe, formatShortDate } from "@/lib/tracker";
import type { TrackerDaySummary } from "@/types/tracker";

const DAYS = 14;

const chartConfig = {
  actual: { label: "Logged", color: "var(--brand-fill)" },
  available: { label: "Available", color: "var(--surface-3)" },
} satisfies ChartConfig;

/** Logged hours over the time you said you had, for the last two weeks. */
export function HoursPerDayCard({
  byDate,
  today,
  pointed,
  onPoint,
  className,
}: {
  byDate: Map<string, TrackerDaySummary>;
  today: string;
  /** The day pointed at here or in the heatmap; its bar stays, the others dim. */
  pointed: string | null;
  onPoint: (date: string | null) => void;
  className?: string;
}) {
  const reduceMotion = useReducedMotion();
  // Memoized: a new array would replay the bars' entrance on every pointer move.
  const data = useMemo(
    () =>
      dateRange(DAYS, today).map((date) => {
        const day = byDate.get(date);
        return {
          date,
          actual: round1((day?.actualMinutes ?? 0) / 60),
          available: round1((day?.availableMinutes ?? 0) / 60),
          day,
        };
      }),
    [byDate, today]
  );
  const dim = data.some((r) => r.date === pointed && r.day);
  // Same average as the Daily average tile: days you planned anything.
  const planned = data.filter((r) => r.day && r.day.total > 0);
  const avg = planned.length
    ? round1(planned.reduce((a, r) => a + (r.day?.actualMinutes ?? 0), 0) / planned.length / 60)
    : 0;
  const best = data.reduce<(typeof data)[number] | null>(
    (b, r) => ((r.day?.actualMinutes ?? 0) > (b?.day?.actualMinutes ?? 0) ? r : b),
    null
  );

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>
          <BarChart3 />
          Hours per day
        </CardTitle>
        <CardAction className="gap-3 text-[11px] text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-brand" aria-hidden />
            Logged
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-border-strong" aria-hidden />
            Available
          </span>
          {avg > 0 && (
            <span className="flex items-center gap-1.5">
              <span className="w-3 border-t border-dashed border-chart-2" aria-hidden />
              {DAYS}-day avg
            </span>
          )}
        </CardAction>
      </CardHeader>
      <Well className="flex flex-1 flex-col px-2 pt-4 pb-1">
        <ChartContainer config={chartConfig} className="aspect-auto min-h-60 w-full flex-1">
          <BarChart
            data={data}
            margin={{ top: 4, right: 8, left: -12, bottom: 0 }}
            barGap={0}
            onMouseMove={(s) => onPoint(s?.activeLabel ?? null)}
            onMouseLeave={() => onPoint(null)}
          >
            <CartesianGrid vertical={false} strokeDasharray="3 3" />
            <XAxis
              xAxisId="bg"
              dataKey="date"
              tickLine={false}
              axisLine={false}
              tickMargin={6}
              height={36}
              interval="preserveStartEnd"
              minTickGap={2}
              tickFormatter={weekday}
              tick={<DayTick today={today} />}
            />
            <XAxis xAxisId="fg" dataKey="date" hide />
            <YAxis
              tickLine={false}
              axisLine={false}
              allowDecimals={false}
              fontSize={11}
              width={40}
              tickFormatter={(v: number) => `${v}h`}
            />
            <ChartTooltip
              cursor={{ fill: "var(--surface-3)", radius: 6, opacity: 0.5 }}
              content={({ active, payload }) => {
                const row = payload?.[0]?.payload as (typeof data)[number] | undefined;
                if (!active || !row) return null;
                return (
                  <div className="space-y-0.5 rounded-lg border border-border bg-popover px-3 py-2 text-xs shadow-raised">
                    <div className="text-muted-foreground">{formatShortDate(row.date)}</div>
                    {row.day ? (
                      <>
                        <div className="tabular font-medium text-foreground">
                          {formatMaybe(row.day.actualMinutes, "0m")}
                          {row.day.availableMinutes ? (
                            <span className="font-normal text-muted-foreground">
                              {" "}
                              of {formatDuration(row.day.availableMinutes)}
                            </span>
                          ) : null}
                        </div>
                        <div className="tabular text-muted-foreground">
                          {row.day.done}/{row.day.total} tasks done
                        </div>
                      </>
                    ) : (
                      <div className="text-muted-foreground">Not tracked</div>
                    )}
                  </div>
                );
              }}
            />
            <Bar
              xAxisId="bg"
              dataKey="available"
              fill="var(--border)"
              radius={[4, 4, 1, 1]}
              maxBarSize={30}
              isAnimationActive={!reduceMotion}
            />
            <Bar
              xAxisId="fg"
              dataKey="actual"
              fill="color-mix(in oklab, var(--brand-fill) var(--bar-mix), transparent)"
              radius={[4, 4, 1, 1]}
              maxBarSize={30}
              isAnimationActive={!reduceMotion}
            >
              {data.map((r) => (
                <Cell
                  key={r.date}
                  fillOpacity={dim && r.date !== pointed ? 0.35 : 1}
                  className="transition-[fill-opacity] duration-150"
                  stroke={r.date === today ? "var(--foreground)" : undefined}
                  strokeOpacity={0.75}
                  strokeWidth={1.5}
                />
              ))}
            </Bar>
            {avg > 0 && (
              <ReferenceLine
                xAxisId="bg"
                y={avg}
                stroke="var(--chart-2)"
                strokeDasharray="4 4"
                ifOverflow="extendDomain"
                label={{
                  value: `avg ${avg}h`,
                  position: "insideTopRight",
                  fontSize: 11,
                  fill: "var(--chart-2)",
                }}
              />
            )}
          </BarChart>
        </ChartContainer>
      </Well>
      <CardFooter>
        <span>
          Last {DAYS} days
          {best?.day?.actualMinutes
            ? ` · best ${weekday(best.date)} ${formatHours(best.day.actualMinutes)}`
            : ""}
        </span>
        <span>Hover a bar for tasks done</span>
      </CardFooter>
    </Card>
  );
}

/** Two-line x label: weekday over the date (or "Today"). */
function DayTick({
  x = 0,
  y = 0,
  payload,
  today,
}: {
  x?: number;
  y?: number;
  payload?: { value: string };
  today: string;
}) {
  const date = payload?.value;
  if (!date) return null;
  const isToday = date === today;
  return (
    <text
      x={x}
      y={y}
      textAnchor="middle"
      fontSize={11}
      fill={isToday ? "var(--foreground)" : "var(--muted-foreground)"}
    >
      <tspan x={x} dy="0.71em">
        {weekday(date)}
      </tspan>
      <tspan x={x} dy="1.35em" className="tabular" fill={isToday ? undefined : "var(--subtle-foreground)"}>
        {isToday ? "Today" : Number(date.slice(8))}
      </tspan>
    </text>
  );
}

const weekday = (key: string) =>
  new Date(`${key}T00:00:00Z`).toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
const round1 = (n: number) => Math.round(n * 10) / 10;
