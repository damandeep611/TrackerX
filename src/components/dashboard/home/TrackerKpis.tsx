"use client";

import { KpiPanel, KpiTile } from "@/components/ui/kpi-tile";
import { formatHours } from "@/lib/insights";
import { dateRange, estimateDrift, formatMaybe, formatShortDate, shiftDate } from "@/lib/tracker";
import type { TrackerDaySummary } from "@/types/tracker";

/** Days the average, completion and estimate cards look back over. */
export const KPI_DAYS = 14;

const HISTORY_HREF = "/dashboard/tracker?tab=history";
const MINUS = "\u2212";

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
  const weekDiff = weekMinutes - prevWeekMinutes;

  const recent = dateRange(KPI_DAYS, today)
    .map((k) => byDate.get(k))
    .filter((d): d is TrackerDaySummary => !!d && d.total > 0);
  const prev = dateRange(KPI_DAYS, shiftDate(today, -KPI_DAYS))
    .map((k) => byDate.get(k))
    .filter((d): d is TrackerDaySummary => !!d && d.total > 0);

  const avgMinutes = recent.length ? sum(recent.map((d) => d.actualMinutes)) / recent.length : 0;
  const prevAvgMinutes = prev.length ? sum(prev.map((d) => d.actualMinutes)) / prev.length : 0;
  const avgDiffHours = round1((avgMinutes - prevAvgMinutes) / 60);

  const doneCount = sum(recent.map((d) => d.done));
  const totalCount = sum(recent.map((d) => d.total));
  const donePct = totalCount ? Math.round((doneCount / totalCount) * 100) : 0;

  const prevDoneCount = sum(prev.map((d) => d.done));
  const prevTotalCount = sum(prev.map((d) => d.total));
  const prevDonePct = prevTotalCount ? Math.round((prevDoneCount / prevTotalCount) * 100) : 0;
  const doneDiffPts = donePct - prevDonePct;

  const drift = estimateDrift(recent);

  return (
    <KpiPanel
      title="Tracker"
      subtitle="· last 7 days, averages over 14"
      historyHref={HISTORY_HREF}
    >
      <KpiTile
        title="This week"
        href={HISTORY_HREF}
        value={round1(weekMinutes / 60)}
        decimals={1}
        unit="h"
        delta={{
          text: `${weekDiff >= 0 ? "+" : MINUS}${formatHours(Math.abs(weekDiff))}`,
          direction: weekDiff >= 0 ? "up" : "down",
          tone: weekDiff >= 0 ? "good" : "bad",
        }}
        caption={`vs ${formatHours(prevWeekMinutes)} the week before`}
        bars={week.map((d) => d?.actualMinutes ?? 0)}
        barLabels={dateRange(7, today).map(
          (k, i) => `${formatShortDate(k)}: ${formatMaybe(week[i]?.actualMinutes, "0m")}`
        )}
        color="var(--chart-1)"
      />
      <KpiTile
        title="Daily average"
        href={HISTORY_HREF}
        value={round1(avgMinutes / 60)}
        decimals={1}
        unit="h"
        delta={
          prev.length > 0
            ? {
                text: `${avgDiffHours >= 0 ? "+" : MINUS}${Math.abs(avgDiffHours)}h`,
                direction: avgDiffHours >= 0 ? "up" : "down",
                tone: avgDiffHours >= 0 ? "good" : "bad",
              }
            : undefined
        }
        caption={`over ${recent.length} planned day${recent.length === 1 ? "" : "s"}`}
        bars={pad7(recent.slice(-7).map((d) => d.actualMinutes))}
        barLabels={labels7(recent, (d) => formatMaybe(d.actualMinutes, "0m"))}
        color="var(--chart-2)"
      />
      <KpiTile
        title="Tasks done"
        href={HISTORY_HREF}
        value={donePct}
        unit="%"
        delta={
          prevTotalCount > 0 && totalCount > 0
            ? {
                text: `${doneDiffPts >= 0 ? "+" : MINUS}${Math.abs(doneDiffPts)} pts`,
                direction: doneDiffPts >= 0 ? "up" : "down",
                tone: doneDiffPts >= 0 ? "good" : "bad",
              }
            : undefined
        }
        caption={`${doneCount} of ${totalCount} in ${KPI_DAYS} days`}
        bars={pad7(recent.slice(-7).map((d) => (d.total ? d.done / d.total : 0)))}
        barLabels={labels7(recent, (d) => `${d.done} of ${d.total} done`)}
        color="var(--chart-4)"
      />
      <KpiTile
        title="Estimates"
        href={HISTORY_HREF}
        value={drift === null ? "—" : `${drift > 0 ? "+" : drift < 0 ? MINUS : ""}${Math.abs(drift)}`}
        unit={drift === null ? undefined : "%"}
        delta={
          drift !== null && drift > 5
            ? { direction: "up", tone: "bad" }
            : drift !== null && drift < -5
              ? { direction: "down", tone: "neutral" }
              : undefined
        }
        caption={
          drift === null
            ? "Fill in actual times to see this"
            : Math.abs(drift) <= 5
              ? "Close to your estimates"
              : drift > 0
                ? "Tasks take longer than planned"
                : "Tasks take less than planned"
        }
        bars={pad7(
          recent
            .slice(-7)
            .map((d) => (d.estimatedWithActual ? d.actualWithEstimate / d.estimatedWithActual : 0))
        )}
        barLabels={labels7(recent, (d) =>
          d.estimatedWithActual
            ? `${formatMaybe(d.actualWithEstimate, "0m")}, est. ${formatMaybe(d.estimatedWithActual)}`
            : "no estimates"
        )}
        color="var(--chart-3)"
      />
    </KpiPanel>
  );
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const round1 = (n: number) => Math.round(n * 10) / 10;
/** "Tue 15 Dec: …" for the same days as the bars; "" for the padding. */
const labels7 = (days: TrackerDaySummary[], text: (d: TrackerDaySummary) => string) => {
  const labels = days.slice(-7).map((d) => `${formatShortDate(d.date)}: ${text(d)}`);
  return Array.from({ length: 7 - labels.length }, () => "").concat(labels);
};
const pad7 = (xs: number[]) =>
  xs.length >= 7 ? xs.slice(-7) : Array.from({ length: 7 - xs.length }, () => 0).concat(xs);
