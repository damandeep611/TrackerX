"use client";

import { useState } from "react";
import { Lightbulb, NotebookPen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, Well } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatDuration } from "@/lib/duration";
import { formatMaybe, mondayOf, shiftDate } from "@/lib/tracker";
import { cn } from "@/lib/utils";
import { TRACKER_HISTORY_DAYS, type TrackerDaySummary } from "@/types/tracker";

/** Weeks shown at first, and added by "Show older weeks". */
const WEEKS_PAGE = 4;

type Filter = "all" | "notes";

interface Week {
  monday: string;
  days: TrackerDaySummary[];
}

/** Every planned day, newest first, grouped by week (Monday start). Click a day to open it. */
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
  const [filter, setFilter] = useState<Filter>("all");
  const [shownWeeks, setShownWeeks] = useState(WEEKS_PAGE);

  const planned = days.filter((d) => d.date <= today && d.total > 0);
  if (planned.length === 0) {
    return (
      <EmptyState
        icon={<NotebookPen />}
        title="No history yet"
        description="Each day you plan in Today is kept here. Come back after a few days to see how your hours add up."
      />
    );
  }

  const list = planned
    .filter((d) => filter === "all" || d.learned)
    .sort((a, b) => b.date.localeCompare(a.date));
  const weeks: Week[] = [];
  for (const d of list) {
    const monday = mondayOf(d.date);
    const last = weeks.at(-1);
    if (last?.monday === monday) last.days.push(d);
    else weeks.push({ monday, days: [d] });
  }
  const visible = weeks.slice(0, shownWeeks);
  const thisMonday = mondayOf(today);
  const notesCount = planned.filter((d) => d.learned).length;

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {planned.length} planned day{planned.length === 1 ? "" : "s"} · {notesCount} with a note
        </p>
        <Tabs
          value={filter}
          onValueChange={(v) => {
            setFilter(v as Filter);
            setShownWeeks(WEEKS_PAGE);
          }}
        >
          <TabsList className="h-8">
            <TabsTrigger value="all" className="text-xs">
              All days
            </TabsTrigger>
            <TabsTrigger value="notes" className="text-xs">
              With notes
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {weeks.length === 0 ? (
        <EmptyState
          compact
          icon={<Lightbulb />}
          title="No notes yet"
          description="Write one thing you learned when you close the day, and it shows up here."
        />
      ) : (
        visible.map((w) => (
          <WeekGroup key={w.monday} week={w} today={today} thisMonday={thisMonday} onOpenDay={onOpenDay} />
        ))
      )}

      <div className="flex flex-col items-center gap-2 text-xs text-subtle-foreground">
        {shownWeeks < weeks.length ? (
          <Button variant="outline" size="sm" className="rounded-full" onClick={() => setShownWeeks((n) => n + WEEKS_PAGE)}>
            Show older weeks
          </Button>
        ) : (
          weeks.length > 0 && <span>That&apos;s everything from the last {Math.round(TRACKER_HISTORY_DAYS / 7)} weeks.</span>
        )}
      </div>
    </div>
  );
}

function WeekGroup({
  week,
  today,
  thisMonday,
  onOpenDay,
}: {
  week: Week;
  today: string;
  thisMonday: string;
  onOpenDay: (date: string) => void;
}) {
  const range = `${dayMonth(week.monday)} – ${dayMonth(shiftDate(week.monday, 6))}`;
  // Older weeks are named by their dates alone.
  const label = week.monday === thisMonday ? "This week" : week.monday === shiftDate(thisMonday, -7) ? "Last week" : null;
  const title = label ?? range;
  const minutes = week.days.reduce((s, d) => s + d.actualMinutes, 0);
  const done = week.days.reduce((s, d) => s + d.done, 0);

  return (
    <section aria-label={title}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-1 pb-2.5">
        <h2 className="text-sm font-medium text-foreground">
          {title}
          {label && <span className="font-normal text-subtle-foreground"> · {range}</span>}
        </h2>
        <p className="tabular text-xs text-muted-foreground">
          <span className="text-foreground">{formatMaybe(minutes, "0m")}</span> · {week.days.length} day
          {week.days.length === 1 ? "" : "s"} · {done} done
        </p>
      </div>
      <Card>
        <Well className="p-1.5">
          <ul className="divide-y divide-border/60">
            {week.days.map((d) => (
              <li key={d.date}>
                <DayRow day={d} isToday={d.date === today} onOpen={() => onOpenDay(d.date)} />
              </li>
            ))}
          </ul>
        </Well>
      </Card>
    </section>
  );
}

function DayRow({ day: d, isToday, onOpen }: { day: TrackerDaySummary; isToday: boolean; onOpen: () => void }) {
  const target = d.availableMinutes ?? d.plannedMinutes;
  const pct = target > 0 ? Math.min((d.actualMinutes / target) * 100, 100) : 0;
  const date = new Date(`${d.date}T00:00:00Z`);

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Open ${isToday ? "today" : d.date}`}
      className="grid w-full grid-cols-[3.5rem_minmax(0,1fr)] gap-x-4 gap-y-3 rounded-lg px-3 py-3.5 text-left outline-none transition-colors hover:bg-card/70 focus-visible:ring-[3px] focus-visible:ring-ring sm:grid-cols-[3.5rem_10rem_minmax(0,1fr)] sm:gap-x-6 dark:hover:bg-surface-3/40"
    >
      <div>
        <div className="text-[11px] tracking-wide text-muted-foreground uppercase">
          {isToday ? "Today" : date.toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" })}
        </div>
        <div className={cn("tabular text-2xl leading-tight tracking-tight", isToday ? "text-brand" : "text-foreground")}>
          {date.getUTCDate()}
        </div>
      </div>

      <div className="space-y-1.5 pt-0.5">
        <div className="tabular text-sm text-foreground">
          {formatMaybe(d.actualMinutes, "0m")}
          {target > 0 && <span className="text-subtle-foreground"> / {formatDuration(target)}</span>}
        </div>
        <div className="h-1 w-full max-w-40 overflow-hidden rounded-full bg-surface-3" aria-hidden>
          <div className="h-full rounded-full bg-brand/80" style={{ width: `${pct}%` }} />
        </div>
        <div className="tabular text-xs text-muted-foreground">
          {d.done}/{d.total} done
          {d.carriedOut > 0 && ` · ${d.carriedOut} carried`}
        </div>
      </div>

      <div className="col-span-2 min-w-0 space-y-1.5 sm:col-span-1 sm:pt-0.5">
        {d.learned && (
          <p className="flex items-start gap-2 text-[13px] leading-relaxed text-foreground/90">
            <Lightbulb className="mt-0.5 size-3.5 shrink-0 text-chart-3" aria-hidden />
            {d.learned}
          </p>
        )}
        {d.titles.length > 0 && (
          <p className="truncate text-xs text-subtle-foreground">
            {d.titles.join(" · ")}
            {d.total > d.titles.length && ` · +${d.total - d.titles.length} more`}
          </p>
        )}
      </div>
    </button>
  );
}

const dayMonth = (key: string) =>
  new Date(`${key}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
