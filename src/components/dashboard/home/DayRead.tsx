import { formatDuration } from "@/lib/duration";
import { formatMaybe, formatShortDate } from "@/lib/tracker";
import type { TrackerDaySummary } from "@/types/tracker";

/** What every chart takes: the days, and the day or skill pointed at anywhere on the page. */
export interface ChartProps {
  byDate: ReadonlyMap<string, TrackerDaySummary>;
  today: string;
  pointed: string | null;
  onPoint: (date: string | null) => void;
  /** The skill pointed at: its hours light up in its colour. */
  skill: LitSkill | null;
}

export interface LitSkill {
  name: string;
  color: string;
  days: Readonly<Record<string, number>>;
}

/** The day pointed at, in one line: "Wed 23 Dec 5h 10m of 6h", with `tasks` also "4 of 6 done". */
export function DayRead({ date, day, today, tasks = false }: { date: string; day: TrackerDaySummary | undefined; today: string; tasks?: boolean }) {
  return (
    <>
      <span className="font-medium text-foreground">{formatShortDate(date)}</span>{" "}
      {date > today ? (
        "still to come"
      ) : !day ? (
        "off"
      ) : (
        <>
          <span className="tabular">{formatMaybe(day.actualMinutes, "0m")}</span>
          {day.availableMinutes ? (
            <>
              {" "}
              of <span className="tabular">{formatDuration(day.availableMinutes)}</span>
            </>
          ) : null}
          {tasks && day.total > 0 && `, ${day.done} of ${day.total} done`}
        </>
      )}
    </>
  );
}

/** The same for a screen reader. */
export const dayLabel = (date: string, day: TrackerDaySummary | undefined) =>
  day
    ? `${formatShortDate(date)}: ${formatMaybe(day.actualMinutes, "0m")} logged, ${day.done} of ${day.total} tasks done`
    : `${formatShortDate(date)}: off`;
