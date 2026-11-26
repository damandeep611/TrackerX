"use client";

import { CheckCircle2, Clock, Gauge, Timer } from "lucide-react";
import { StatCard, StatGrid } from "@/components/ui/stat-card";
import { formatHours } from "@/lib/insights";
import { dateRange, estimateDrift, shiftDate } from "@/lib/tracker";
import type { TrackerDaySummary } from "@/types/tracker";

/** Days the average, completion and estimate cards look back over. */
export const KPI_DAYS = 14;

/** Tracker numbers: this week's hours, daily average, completion, estimate accuracy. */
export function TrackerKpis({
  byDate,
  today,
}: {
  byDate: Map<string, TrackerDaySummary>;
  today: string;
}) {
  const week = dateRange(7, today).map((k) => byDate.get(k));
  const prevWeek = dateRange(7, shiftDate(today, -7)).map((k) => byDate.get(k));
  const weekMinutes = sum(week.map((d) => d?.actualMinutes ?? 0));
  const prevWeekMinutes = sum(prevWeek.map((d) => d?.actualMinutes ?? 0));

  const recent = dateRange(KPI_DAYS, today)
    .map((k) => byDate.get(k))
    .filter((d): d is TrackerDaySummary => !!d && d.total > 0);
  const avgMinutes = recent.length ? sum(recent.map((d) => d.actualMinutes)) / recent.length : 0;
  const doneCount = sum(recent.map((d) => d.done));
  const totalCount = sum(recent.map((d) => d.total));
  const drift = estimateDrift(recent);

  return (
    <StatGrid>
      <StatCard
        icon={<Clock />}
        title="This week"
        value={round1(weekMinutes / 60)}
        decimals={1}
        unit="h"
        sparkline={week.map((d) => d?.actualMinutes ?? 0)}
        caption={`Last 7 days · ${formatHours(prevWeekMinutes)} the week before`}
      />
      <StatCard
        icon={<Timer />}
        title="Daily average"
        value={round1(avgMinutes / 60)}
        decimals={1}
        unit="h"
        color="var(--chart-2)"
        sparkline={recent.slice(-7).map((d) => d.actualMinutes)}
        caption={`Over ${recent.length} planned day${recent.length === 1 ? "" : "s"}`}
      />
      <StatCard
        icon={<CheckCircle2 />}
        title="Tasks done"
        value={totalCount ? Math.round((doneCount / totalCount) * 100) : 0}
        unit="%"
        color="var(--chart-4)"
        sparkline={recent.slice(-7).map((d) => (d.total ? d.done / d.total : 0))}
        caption={`${doneCount} of ${totalCount} in ${KPI_DAYS} days`}
      />
      <StatCard
        icon={<Gauge />}
        title="Estimates"
        value={drift === null ? "—" : `${drift > 0 ? "+" : ""}${drift}`}
        unit={drift === null ? undefined : "%"}
        color="var(--chart-3)"
        sparkline={recent
          .slice(-7)
          .map((d) => (d.estimatedWithActual ? d.actualWithEstimate / d.estimatedWithActual : 0))}
        caption={
          drift === null
            ? "Fill in actual times to see this"
            : Math.abs(drift) <= 5
              ? "Close to your estimates"
              : drift > 0
                ? "Tasks take longer than planned"
                : "Tasks take less than planned"
        }
      />
    </StatGrid>
  );
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const round1 = (n: number) => Math.round(n * 10) / 10;
