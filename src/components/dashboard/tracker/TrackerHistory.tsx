"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Lightbulb, NotebookPen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, Well } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { useDialMode } from "@/hooks/useDialMode";
import { useNowMinute } from "@/hooks/useNowMinute";
import {
  buildClockSegments,
  DEFAULT_WINDOW_START,
  formatClock,
  minuteOfDay,
  type ClockSegment,
  type DialMode,
} from "@/lib/day-clock";
import { formatDuration } from "@/lib/duration";
import { formatMaybe, formatShortDate, mondayOf, shiftDate } from "@/lib/tracker";
import { cn } from "@/lib/utils";
import { TRACKER_HISTORY_DAYS, type TrackerDaySummary } from "@/types/tracker";

/** Weeks shown at first, and added by "Show older weeks". */
const WEEKS_PAGE = 4;
/** "A usual day" looks at this many days, today included. */
const USUAL_DAYS = 14;
/** Bin width of the "A usual day" histogram, in minutes. */
const USUAL_BIN = 30;
/** Share of the planned time that counts as a full day (mini bar turns green). */
const GOOD_DAY = 0.85;

/** Label column · bar · total column; on phones the bar drops under the label and total. */
const ROW_GRID =
  "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 sm:grid-cols-[7rem_minmax(0,1fr)_7.5rem]";
const BAR_CELL = "order-last col-span-2 sm:order-none sm:col-span-1 sm:col-start-2 sm:row-start-1";
const END_CELL = "justify-self-end sm:col-start-3 sm:row-start-1";

interface DayLine {
  date: string;
  day: TrackerDaySummary | null;
  /** Logged time only, where it happened. */
  segments: ClockSegment[];
  window: { from: number; to: number } | null;
}

interface Week {
  monday: string;
  days: DayLine[];
}

/**
 * Every day of the last 13 weeks as a bar across the hours: the lighter band is
 * the window set for the day, the marks are logged time (green = a finished
 * task, brand = still open, amber = outside the window). Newest first, grouped
 * by week. A row opens to show the day's tasks, its note and a link to the day.
 */
export function TrackerHistory({
  days,
  today,
  onOpenDay,
}: {
  /** Summaries of the days that exist, any order. */
  days: TrackerDaySummary[];
  today: string;
  onOpenDay: (date: string) => void;
}) {
  const [shownWeeks, setShownWeeks] = useState(WEEKS_PAGE);
  const [open, setOpen] = useState<string | null>(null);
  const [mode] = useDialMode();
  const nowMinute = useNowMinute();

  const { weeks, axis, usual } = useMemo(() => buildHistory(days, today), [days, today]);

  if (weeks.length === 0) {
    return (
      <EmptyState
        icon={<NotebookPen />}
        title="No history yet"
        description="Each day you plan in Today is kept here. Come back after a few days to see how your hours add up."
      />
    );
  }

  const visible = weeks.slice(0, shownWeeks);
  const thisMonday = mondayOf(today);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-muted-foreground">
          When you worked, day by day. The lighter band is the window you set for the day. Open a day to see its tasks.
        </p>
        <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label="Legend">
          <LegendItem className="bg-success">Finished task</LegendItem>
          <LegendItem className="bg-brand">Still open</LegendItem>
          <LegendItem className="bg-warning">Outside the window</LegendItem>
        </ul>
      </div>

      <Card className="gap-1">
        {usual && (
          <Well className={cn(ROW_GRID, "px-3.5 py-3")}>
            <div>
              <div className="text-[13px] font-medium text-foreground">A usual day</div>
              <div className="text-[11px] text-subtle-foreground">last {USUAL_DAYS} days</div>
            </div>
            <div className={cn(BAR_CELL, "flex h-7 items-end gap-px")} aria-hidden>
              {usual.bins.map((v, i) => (
                <div
                  key={i}
                  className="min-h-px flex-1 rounded-t-[2px] bg-brand"
                  style={{ height: `${Math.max(v * 100, 4)}%`, opacity: 0.3 + v * 0.7 }}
                />
              ))}
            </div>
            <p className={cn(END_CELL, "text-right text-xs text-muted-foreground")}>
              Most work
              <br />
              <span className="text-foreground">
                {hourLabel(usual.peakFrom, mode)} to {hourLabel(usual.peakFrom + 180, mode)}
              </span>
            </p>
          </Well>
        )}

        <div className={cn(ROW_GRID, "px-3.5 pt-2")}>
          <span className="hidden sm:block" />
          <div className={cn(BAR_CELL, "tabular relative h-4 text-[11px] text-subtle-foreground")} aria-hidden>
            {axis.ticks.map((t) => (
              <span
                key={t}
                className="absolute whitespace-nowrap"
                style={{
                  left: `${pos(t, axis)}%`,
                  transform: t === axis.from ? undefined : t === axis.to ? "translateX(-100%)" : "translateX(-50%)",
                }}
              >
                {hourLabel(t, mode)}
              </span>
            ))}
          </div>
          <span className="hidden text-right text-[11px] text-subtle-foreground sm:block">logged / plan</span>
        </div>

        <div className="pb-1.5">
          {visible.map((w) => (
            <WeekGroup
              key={w.monday}
              week={w}
              thisMonday={thisMonday}
              today={today}
              axis={axis}
              mode={mode}
              nowMinute={nowMinute}
              open={open}
              onToggle={(d) => setOpen((o) => (o === d ? null : d))}
              onOpenDay={onOpenDay}
            />
          ))}
        </div>
      </Card>

      <div className="flex flex-col items-center gap-2 text-xs text-subtle-foreground">
        {shownWeeks < weeks.length ? (
          <Button variant="outline" size="sm" className="rounded-full" onClick={() => setShownWeeks((n) => n + WEEKS_PAGE)}>
            Show older weeks
          </Button>
        ) : (
          <span>That&apos;s everything from the last {Math.round(TRACKER_HISTORY_DAYS / 7)} weeks.</span>
        )}
      </div>
    </div>
  );
}

function LegendItem({ className, children }: { className: string; children: ReactNode }) {
  return (
    <li className="flex items-center gap-1.5">
      <span className={cn("size-2 rounded-full", className)} aria-hidden />
      {children}
    </li>
  );
}

function WeekGroup({
  week,
  thisMonday,
  today,
  axis,
  mode,
  nowMinute,
  open,
  onToggle,
  onOpenDay,
}: {
  week: Week;
  thisMonday: string;
  today: string;
  axis: Axis;
  mode: DialMode;
  nowMinute: number | null;
  open: string | null;
  onToggle: (date: string) => void;
  onOpenDay: (date: string) => void;
}) {
  const range = `${dayMonth(week.monday)} to ${dayMonth(shiftDate(week.monday, 6))}`;
  const title =
    week.monday === thisMonday ? "This week" : week.monday === shiftDate(thisMonday, -7) ? "Last week" : range;
  const minutes = week.days.reduce((s, d) => s + (d.day?.actualMinutes ?? 0), 0);
  const plan = week.days.reduce((s, d) => s + (d.day ? target(d.day) : 0), 0);
  const best = week.days.reduce<DayLine | null>(
    (b, d) => ((d.day?.actualMinutes ?? 0) > (b?.day?.actualMinutes ?? 0) ? d : b),
    null
  );
  const worked = week.days.filter((d) => (d.day?.actualMinutes ?? 0) > 0).length;
  const notes = [
    plan > 0 && `${Math.round((minutes / plan) * 100)}% of plan`,
    best && worked > 1 && `best day ${weekday(best.date, "long")}`,
  ].filter(Boolean);

  return (
    <section aria-label={title}>
      <div className="flex flex-wrap items-baseline gap-x-3.5 gap-y-1 px-3.5 pt-4 pb-1.5">
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
        <span className="tabular text-xs text-muted-foreground">
          {formatMaybe(minutes, "0m")}
          {week.monday === thisMonday && <span className="font-sans"> so far</span>}
        </span>
        {notes.length > 0 && <span className="text-xs text-subtle-foreground">{notes.join(", ")}</span>}
        <span className="min-w-6 flex-1 self-center border-t border-border" aria-hidden />
      </div>
      <ul>
        {week.days.map((d) => (
          <li key={d.date}>
            <DayRow
              line={d}
              isToday={d.date === today}
              axis={axis}
              mode={mode}
              nowMinute={d.date === today ? nowMinute : null}
              open={open === d.date}
              onToggle={() => onToggle(d.date)}
              onOpenDay={() => onOpenDay(d.date)}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

function DayRow({
  line,
  isToday,
  axis,
  mode,
  nowMinute,
  open,
  onToggle,
  onOpenDay,
}: {
  line: DayLine;
  isToday: boolean;
  axis: Axis;
  mode: DialMode;
  nowMinute: number | null;
  open: boolean;
  onToggle: () => void;
  onOpenDay: () => void;
}) {
  const d = line.day;
  const label = isToday ? "Today" : formatShortDate(line.date);
  const detailId = `history-${line.date}`;

  if (!d || d.total === 0) {
    return (
      <div className={cn(ROW_GRID, "px-3.5 py-1.5")}>
        <span className="text-[13px] text-subtle-foreground">{label}</span>
        <div className={cn(BAR_CELL, "h-6 rounded-md bg-surface-2/50")} aria-hidden />
        <span className={cn(END_CELL, "text-[13px] text-subtle-foreground")}>off</span>
      </div>
    );
  }

  const plan = target(d);
  const pct = plan > 0 ? Math.min(d.actualMinutes / plan, 1) : 0;

  return (
    <>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={detailId}
        aria-label={`${label}: ${formatMaybe(d.actualMinutes, "nothing")} logged${plan > 0 ? ` of ${formatDuration(plan)}` : ""}`}
        className={cn(
          ROW_GRID,
          "w-full rounded-xl px-3.5 py-1.5 text-left outline-none transition-colors hover:bg-surface-2/70 focus-visible:ring-[3px] focus-visible:ring-ring",
          open && "bg-surface-2"
        )}
      >
        <span className={cn("flex items-center gap-1.5 text-[13px]", isToday ? "text-foreground" : "text-muted-foreground")}>
          {label}
          {d.learned && <Lightbulb className="size-3 text-chart-3" aria-label="Has a note" />}
        </span>
        <span className={cn(BAR_CELL, "relative block h-6 overflow-hidden rounded-md bg-surface-2")} aria-hidden>
          {line.window && (
            <span
              className="absolute inset-y-0 rounded-[4px] bg-surface-3"
              style={{ left: `${pos(line.window.from, axis)}%`, width: `${span(line.window.from, line.window.to, axis)}%` }}
            />
          )}
          {line.segments.map((s, i) => (
            <span
              key={i}
              className={cn(
                "absolute inset-y-[5px] min-w-[2px] rounded-[3px]",
                s.over ? "bg-warning" : s.done ? "bg-success" : "bg-brand"
              )}
              style={{ left: `${pos(s.from, axis)}%`, width: `${span(s.from, s.to, axis)}%` }}
            />
          ))}
          {nowMinute !== null && nowMinute >= axis.from && nowMinute <= axis.to && (
            <span className="absolute -inset-y-0.5 w-0.5 rounded-full bg-foreground" style={{ left: `${pos(nowMinute, axis)}%` }} />
          )}
        </span>
        <span className={cn(END_CELL, "flex items-center gap-2")}>
          <span className="tabular text-[13px] text-foreground">{formatMaybe(d.actualMinutes, "0m")}</span>
          <span className="h-1 w-9 overflow-hidden rounded-full bg-surface-3" aria-hidden>
            <span
              className={cn("block h-full rounded-full", pct >= GOOD_DAY ? "bg-success" : "bg-brand")}
              style={{ width: `${pct * 100}%` }}
            />
          </span>
        </span>
      </button>
      {open && <DayDetail id={detailId} day={d} mode={mode} isToday={isToday} onOpenDay={onOpenDay} />}
    </>
  );
}

function DayDetail({
  id,
  day,
  mode,
  isToday,
  onOpenDay,
}: {
  id: string;
  day: TrackerDaySummary;
  mode: DialMode;
  isToday: boolean;
  onOpenDay: () => void;
}) {
  // Each task at the time its first log started; tasks with no log go last.
  const rows = day.tasks
    .map((t) => {
      const starts = t.logs.map((l) => minuteOfDay(l.loggedAt, day.date) - l.minutes);
      return { ...t, at: starts.length > 0 ? Math.min(...starts) : null };
    })
    .sort((a, b) => (a.at ?? Infinity) - (b.at ?? Infinity));

  return (
    <div id={id} className="mx-3.5 mt-1 mb-3 rounded-xl border border-border bg-surface-2 px-3.5 py-3 sm:ml-[8.75rem]">
      <ul className="space-y-0.5">
        {rows.map((t, i) => (
          <li
            key={i}
            className="grid grid-cols-[4.5rem_0.5rem_minmax(0,1fr)_auto] items-center gap-x-2.5 py-1 text-[13px] sm:grid-cols-[4.5rem_0.5rem_minmax(0,1fr)_4rem_4rem]"
          >
            <span className="tabular text-xs text-subtle-foreground">
              {t.at === null ? "—" : formatClock(t.at, mode)}
            </span>
            <span className={cn("size-2 rounded-full", t.done ? "bg-success" : "bg-brand")} aria-label={t.done ? "Done" : "Open"} />
            <span className={cn("min-w-0 truncate", t.done ? "text-foreground" : "text-muted-foreground")}>{t.title}</span>
            <span className="tabular hidden text-right text-xs text-subtle-foreground sm:block">
              {formatMaybe(t.estimateMinutes)}
            </span>
            <span className="tabular text-right text-foreground">{formatMaybe(t.actualMinutes)}</span>
          </li>
        ))}
      </ul>
      {day.learned && (
        <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
          <span className="text-chart-3">Learned</span> {day.learned}
        </p>
      )}
      <Button variant="link" size="sm" className="mt-1 h-auto px-0 text-muted-foreground hover:text-foreground" onClick={onOpenDay}>
        Open {isToday ? "today" : weekday(day.date, "long")}
      </Button>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Data                                                                       */
/* -------------------------------------------------------------------------- */

interface Axis {
  from: number;
  to: number;
  ticks: number[];
}

const target = (d: TrackerDaySummary) => d.availableMinutes ?? d.plannedMinutes;
const pos = (m: number, a: Axis) => ((Math.min(Math.max(m, a.from), a.to) - a.from) / (a.to - a.from)) * 100;
const span = (from: number, to: number, a: Axis) => Math.max(pos(to, a) - pos(from, a), 0);

function buildHistory(days: TrackerDaySummary[], today: string) {
  const byDate = new Map(days.map((d) => [d.date, d]));
  const planned = days.filter((d) => d.date <= today && d.total > 0).map((d) => d.date).sort();
  if (planned.length === 0) return { weeks: [] as Week[], axis: makeAxis(7 * 60, 22 * 60), usual: null };

  // Every day from the first planned one to today, newest first.
  const lines: DayLine[] = [];
  for (let date = today; date >= planned[0]; date = shiftDate(date, -1)) {
    const day = byDate.get(date) ?? null;
    if (!day) {
      lines.push({ date, day, segments: [], window: null });
      continue;
    }
    const start = day.availableFrom ?? DEFAULT_WINDOW_START;
    const segments = buildClockSegments(day.tasks, start, day.availableMinutes, { dayDate: date, nowMinute: null }).filter(
      (s) => s.kind === "logged"
    );
    const window = day.availableMinutes ? { from: start, to: start + day.availableMinutes } : null;
    lines.push({ date, day, segments, window });
  }

  const weeks: Week[] = [];
  for (const l of lines) {
    const monday = mondayOf(l.date);
    const last = weeks.at(-1);
    if (last?.monday === monday) last.days.push(l);
    else weeks.push({ monday, days: [l] });
  }

  // One axis for every row: the hours anything happened in, whole hours, at least 6h.
  let lo = Infinity;
  let hi = -Infinity;
  for (const l of lines) {
    for (const s of l.segments) {
      lo = Math.min(lo, s.from);
      hi = Math.max(hi, s.to);
    }
    if (l.window) {
      lo = Math.min(lo, l.window.from);
      hi = Math.max(hi, l.window.to);
    }
  }
  if (!Number.isFinite(lo)) {
    lo = 7 * 60;
    hi = 22 * 60;
  }
  lo = Math.max(0, Math.floor(lo / 60) * 60);
  hi = Math.min(1440, Math.ceil(hi / 60) * 60);
  if (hi - lo < 360) hi = Math.min(1440, lo + 360);
  const axis = makeAxis(lo, hi);

  // A usual day: logged minutes per half hour over the last two weeks.
  const binCount = Math.ceil((axis.to - axis.from) / USUAL_BIN);
  const bins = new Array<number>(binCount).fill(0);
  const since = shiftDate(today, -(USUAL_DAYS - 1));
  for (const l of lines) {
    if (l.date < since) continue;
    for (const s of l.segments) {
      for (let b = 0; b < binCount; b++) {
        const from = axis.from + b * USUAL_BIN;
        bins[b] += Math.max(0, Math.min(s.to, from + USUAL_BIN) - Math.max(s.from, from));
      }
    }
  }
  const max = Math.max(...bins);
  let usual: { bins: number[]; peakFrom: number } | null = null;
  if (max > 0) {
    // The three hours with the most logged time.
    const width = 180 / USUAL_BIN;
    let best = 0;
    let bestAt = 0;
    for (let b = 0; b + width <= binCount; b++) {
      const sum = bins.slice(b, b + width).reduce((a, v) => a + v, 0);
      if (sum > best) {
        best = sum;
        bestAt = b;
      }
    }
    usual = { bins: bins.map((v) => v / max), peakFrom: axis.from + bestAt * USUAL_BIN };
  }

  return { weeks, axis, usual };
}

function makeAxis(from: number, to: number): Axis {
  const step = to - from > 12 * 60 ? 180 : 120;
  const ticks: number[] = [];
  for (let t = from; t <= to; t += step) ticks.push(t);
  return { from, to, ticks };
}

/** "7 am" / "1 pm" on the 12h dial, "07:00" on the 24h one. */
function hourLabel(minute: number, mode: DialMode): string {
  if (mode === "24h") return formatClock(minute, mode);
  const h = Math.floor((((minute % 1440) + 1440) % 1440) / 60);
  const m = (((minute % 60) + 60) % 60);
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h >= 12 ? "pm" : "am"}`;
}

const weekday = (key: string, style: "short" | "long") =>
  new Date(`${key}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: style, timeZone: "UTC" });

const dayMonth = (key: string) =>
  new Date(`${key}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
