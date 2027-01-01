"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Lightbulb, NotebookPen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { RollingText } from "@/components/ui/metric";
import { PageHeader } from "@/components/ui/page";
import { Skeleton } from "@/components/ui/skeleton";
import { useDialMode } from "@/hooks/useDialMode";
import { useDrawIn } from "@/hooks/useDrawIn";
import { useNowMinute } from "@/hooks/useNowMinute";
import { hoursInWords } from "@/lib/forecast";
import {
  historyAxis,
  historyWeeks,
  loggedOn,
  NO_SKILL,
  PEAK_MINUTES,
  skillOf,
  usualHours,
  type HistoryAxis,
  type HistoryDay,
  type HistoryFilter,
  type HistoryWeek,
} from "@/lib/history";
import { duration, ease } from "@/lib/motion";
import { formatMaybe, formatShortDate, mondayOf, shiftDate } from "@/lib/tracker";
import { cn } from "@/lib/utils";
import type { TrackerDaySummary } from "@/types/tracker";
import { dayMonth, hourLabel, pos, ROW_GRID, span, weekday } from "./history-grid";
import { HistoryDayCard, type HistorySkill } from "./HistoryDayCard";
import { BackToTop, HistoryScale } from "./HistoryScale";
import { useSkillOptions } from "./SkillLink";

/**
 * Every day of the last 13 weeks as a bar across the hours, in the colours of the skills,
 * beside the day that is picked. The chips on top count one skill only: other time fades,
 * every total and the usual hours follow. Where there is no room beside the list, the
 * picked day opens under its row.
 */
export function TrackerHistory({
  days,
  today,
  onBack,
  onOpenDay,
}: {
  /** Summaries of the days that exist, any order; undefined while loading. */
  days: TrackerDaySummary[] | undefined;
  today: string;
  onBack: () => void;
  onOpenDay: (date: string) => void;
}) {
  const [filter, setFilter] = useState<HistoryFilter>(null);
  const [picked, setPicked] = useState<string | null>(null);
  // Only narrow pages fold the picked day away.
  const [unfolded, setUnfolded] = useState(false);
  const [hot, setHot] = useState<number | null>(null);
  const [mode] = useDialMode();
  const nowMinute = useNowMinute();
  const list = useRef<HTMLDivElement>(null);
  const options = useSkillOptions();

  const weeks = useMemo(() => historyWeeks(days ?? [], today), [days, today]);
  const lines = useMemo(() => weeks.flatMap((w) => w.days), [weeks]);
  const axis = useMemo(() => historyAxis(lines), [lines]);
  const usual = useMemo(() => usualHours(lines, axis, filter), [lines, axis, filter]);

  // Only skills with time in these weeks get a chip.
  const skills = useMemo(() => {
    const used = new Set(lines.flatMap((l) => (l.day?.tasks ?? []).filter((t) => t.actualMinutes).map(skillOf)));
    const named: HistorySkill[] = options.map((s) => ({ id: s.id, name: s.name, color: s.color }));
    return new Map([...named, { id: NO_SKILL, name: "No skill", color: null }].filter((s) => used.has(s.id)).map((s) => [s.id, s]));
  }, [lines, options]);

  const has = (l: HistoryDay) => loggedOn(l, filter) > 0;
  const shown = lines.find((l) => l.date === picked) ?? lines.find(has) ?? lines[0];

  const pick = (date: string) => {
    setPicked(date);
    setHot(null);
  };
  const choose = (next: HistoryFilter) => {
    setFilter(next);
    setHot(null);
    // A day without the skill would say 0m: go to the last one that has it.
    if (next !== null && shown && loggedOn(shown, next) === 0) pick(lines.find((l) => loggedOn(l, next) > 0)?.date ?? shown.date);
  };

  // Up and down walk through the days (with the picked skill).
  const walk = useRef<(step: 1 | -1) => void>(() => {});
  useEffect(() => {
    walk.current = (step) => {
      const at = lines.findIndex((l) => l.date === shown?.date);
      const next = (step === 1 ? lines.slice(at + 1) : lines.slice(0, Math.max(at, 0)).reverse()).find((l) => filter === null || has(l));
      if (!next) return;
      pick(next.date);
      const row = list.current?.querySelector<HTMLElement>(`[data-row-day="${next.date}"]`);
      if (row && document.activeElement?.matches("[data-row-day]")) row.focus({ preventScroll: true });
      row?.scrollIntoView({ block: "nearest" });
    };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key !== "ArrowDown" && e.key !== "ArrowUp") || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      if ((e.target as HTMLElement).closest("input, textarea, select, [contenteditable=true], [role=menu], [role=dialog]")) return;
      e.preventDefault();
      walk.current(e.key === "ArrowDown" ? 1 : -1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const skill = filter === null ? null : skills.get(filter) ?? null;
  const peak = usual.peakFrom === null ? null : `${hourLabel(usual.peakFrom, mode)} to ${hourLabel(usual.peakFrom + PEAK_MINUTES, mode)}`;
  const header = (
    <PageHeader
      title="History"
      description={
        peak === null
          ? "Every day you planned, and when you worked."
          : skill && filter !== NO_SKILL
            ? `You usually work on ${skill.name} from ${peak}.`
            : `Your busiest hours are ${peak}.`
      }
      actions={
        <Button variant="outline" size="sm" onClick={onBack}>
          Back to today
        </Button>
      }
    />
  );

  if (!days) {
    return (
      <>
        {header}
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_21rem]" aria-busy="true" aria-label="Loading history">
          <Skeleton className="h-[36rem] rounded-2xl" />
          <Skeleton className="h-80 rounded-2xl max-lg:hidden" />
        </div>
      </>
    );
  }
  if (!shown) {
    return (
      <>
        {header}
        <EmptyState
          icon={<NotebookPen />}
          title="No history yet"
          description="Each day you plan in Today is kept here. Come back after a few days to see how your hours add up."
        />
      </>
    );
  }

  const total = lines.reduce((sum, l) => sum + loggedOn(l, filter), 0);
  const worked = lines.filter(has).length;
  const thisMonday = mondayOf(today);
  const nameOf = (monday: string) =>
    monday === thisMonday
      ? "This week"
      : monday === shiftDate(thisMonday, -7)
        ? "Last week"
        : `${dayMonth(monday)} to ${dayMonth(shiftDate(monday, 6))}`;
  const card = {
    line: shown,
    title: shown.date === today ? "Today" : `${weekday(shown.date)} ${dayMonth(shown.date)}`,
    week: nameOf(mondayOf(shown.date)),
    filter,
    skills,
    mode,
    hot,
    onPoint: setHot,
    onOpenDay: () => onOpenDay(shown.date),
  };

  return (
    <div className="@container/history space-y-3">
      <div className="pb-2">{header}</div>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        {skills.size > 1 ? (
          <div role="group" aria-label="Filter by skill" className="flex min-w-0 flex-wrap gap-1.5">
            <FilterChip on={filter === null} onClick={() => choose(null)}>
              Everything
            </FilterChip>
            {[...skills.values()].map((s) => (
              <FilterChip key={s.id} on={filter === s.id} onClick={() => choose(filter === s.id ? null : s.id)}>
                <span className="size-2 shrink-0 rounded-full" style={{ background: s.color ?? "var(--subtle-foreground)" }} aria-hidden />
                <span className="truncate">{s.name}</span>
              </FilterChip>
            ))}
          </div>
        ) : (
          <span />
        )}
        <p className="text-[13px] text-muted-foreground" aria-live="polite">
          <RollingText value={hoursInWords(total)} className="tabular font-semibold text-foreground" /> on {worked}{" "}
          {worked === 1 ? "day" : "days"}
        </p>
      </div>

      <div className="grid items-start gap-6 @4xl/history:grid-cols-[minmax(0,1fr)_21rem] @5xl/history:grid-cols-[minmax(0,1fr)_25rem]">
        <div ref={list} className="@container min-w-0">
          <HistoryScale usual={usual} axis={axis} mode={mode} color={skill?.color ?? null} rows={list} />
          {weeks.map((w) => (
            <Week key={w.monday} name={nameOf(w.monday)} week={w} filter={filter}>
              {w.days.map((l, i) => {
                const on = l.date === shown.date;
                return (
                  <li key={l.date}>
                    <DayRow
                      line={l}
                      order={i}
                      today={today}
                      axis={axis}
                      skills={skills}
                      filter={filter}
                      nowMinute={l.date === today ? nowMinute : null}
                      on={on}
                      unfolded={on && unfolded}
                      hot={on ? hot : null}
                      onPoint={on ? setHot : undefined}
                      onPick={() => {
                        setUnfolded(!(on && unfolded));
                        pick(l.date);
                      }}
                    />
                    <AnimatePresence initial={false}>
                      {on && unfolded && (
                        <motion.div
                          className="overflow-hidden @4xl/history:hidden"
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: duration.base, ease: ease.out }}
                        >
                          <HistoryDayCard {...card} className="mt-1.5 mb-3" />
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </li>
                );
              })}
            </Week>
          ))}
          <p className="px-2 pt-6 pb-2 text-xs text-subtle-foreground">
            The last 13 weeks of Today. Time added on a skill&apos;s own page has no time of day, so it isn&apos;t here.
          </p>
          <BackToTop />
        </div>
        <HistoryDayCard
          {...card}
          className="sticky top-4 max-h-[calc(100dvh-2rem)] @max-4xl/history:hidden"
          hint={
            <span className="flex items-center gap-1">
              <Key>↑</Key>
              <Key>↓</Key>
              <span className="ml-1">other days</span>
            </span>
          }
        />
      </div>
    </div>
  );
}

function Key({ children }: { children: string }) {
  return <kbd className="grid h-5 min-w-5 place-items-center rounded-md border border-border bg-surface-2 font-sans text-[11px]">{children}</kbd>;
}

function FilterChip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "inline-flex h-8 max-w-56 items-center gap-2 rounded-full px-3 text-[13px] whitespace-nowrap transition-[background-color,color,transform] duration-150 outline-none focus-visible:ring-[3px] focus-visible:ring-ring active:scale-[0.97]",
        on ? "bg-foreground text-background" : "bg-surface-3 text-foreground hover:bg-border-strong"
      )}
    >
      {children}
    </button>
  );
}

/** Its name, its total, and its days; a week with nothing planned is its name only. */
function Week({ name, week, filter, children }: { name: string; week: HistoryWeek; filter: HistoryFilter; children: React.ReactNode }) {
  const [ref, play] = useDrawIn<HTMLElement>();
  const minutes = week.days.reduce((sum, l) => sum + loggedOn(l, filter), 0);
  const empty = week.days.every((l) => !l.day);
  return (
    <section ref={ref} aria-label={name} style={play}>
      <div className={cn("flex items-baseline gap-3 px-2 pt-5 pb-1.5 transition-opacity", minutes === 0 && "opacity-50")}>
        <h2 className="text-sm font-semibold text-foreground">{name}</h2>
        {minutes > 0 ? (
          <RollingText value={formatMaybe(minutes)} className="tabular text-[13px] text-muted-foreground" />
        ) : (
          <span className="text-[13px] text-muted-foreground">{empty ? "nothing planned" : "nothing logged"}</span>
        )}
      </div>
      {!empty && <ul>{children}</ul>}
    </section>
  );
}

function DayRow({
  line,
  order,
  today,
  axis,
  skills,
  filter,
  nowMinute,
  on,
  unfolded,
  hot,
  onPoint,
  onPick,
}: {
  line: HistoryDay;
  /** Its place in the week, for the draw-in. */
  order: number;
  today: string;
  axis: HistoryAxis;
  skills: ReadonlyMap<string, HistorySkill>;
  filter: HistoryFilter;
  nowMinute: number | null;
  on: boolean;
  unfolded: boolean;
  hot: number | null;
  onPoint?: (task: number | null) => void;
  onPick: () => void;
}) {
  const minutes = loggedOn(line, filter);
  const label = line.date === today ? "Today" : formatShortDate(line.date);
  const total = minutes > 0 ? formatMaybe(minutes) : filter !== null ? "" : line.day ? "0m" : "off";
  return (
    <button
      type="button"
      data-row-day={line.date}
      aria-pressed={on}
      aria-expanded={unfolded}
      aria-label={`${label}: ${minutes > 0 ? `${formatMaybe(minutes)} logged` : line.day ? "nothing logged" : "nothing planned"}`}
      onClick={onPick}
      className={cn(
        ROW_GRID,
        "h-9 w-full scroll-mt-20 scroll-mb-4 rounded-lg text-left outline-none transition-[background-color,opacity] duration-200 hover:bg-surface-2 focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:ring-inset",
        on && "bg-surface-2",
        filter !== null && minutes === 0 && "opacity-35"
      )}
    >
      <span
        className={cn(
          "flex items-center gap-1.5 text-[13px] whitespace-nowrap",
          on || line.date === today ? "text-foreground" : "text-muted-foreground"
        )}
      >
        {label}
        {line.day?.learned && <Lightbulb className="size-3 shrink-0 text-chart-3 @max-2xl:hidden" aria-label="Has a note" />}
      </span>
      <span
        className="relative block h-[22px] rounded-md bg-foreground/4"
        aria-hidden
        onPointerOver={onPoint && ((e) => onPoint(taskUnder(e.target)))}
        onPointerLeave={onPoint && (() => onPoint(null))}
      >
        {line.window && (
          <span
            className="absolute inset-y-0 rounded-md bg-foreground/6"
            style={{ left: `${pos(line.window.from, axis)}%`, width: `${span(line.window.from, line.window.to, axis)}%` }}
          />
        )}
        {line.marks.map((m, i) => (
          <span
            key={i}
            data-task={m.task}
            className={cn(
              "sweep-in absolute min-w-[3px] rounded-[4px] border-r border-background/40 bg-subtle-foreground bg-clip-padding transition-[opacity,top,bottom] duration-200",
              hot === m.task ? "inset-y-px" : "inset-y-1",
              ((filter !== null && m.skill !== filter) || (hot !== null && hot !== m.task)) && "opacity-20"
            )}
            style={
              {
                left: `${pos(m.from, axis)}%`,
                width: `${span(m.from, m.to, axis)}%`,
                backgroundColor: skills.get(m.skill)?.color ?? undefined,
                "--at": `${(order * 0.03 + i * 0.02).toFixed(2)}s`,
              } as React.CSSProperties
            }
          />
        ))}
        {nowMinute !== null && nowMinute >= axis.from && nowMinute <= axis.to && (
          <span className="absolute -inset-y-[3px] w-0.5 rounded-full bg-foreground" style={{ left: `${pos(nowMinute, axis)}%` }} />
        )}
      </span>
      <span className={cn("tabular justify-self-end text-[13px] whitespace-nowrap", minutes > 0 ? "text-foreground" : "text-subtle-foreground")}>
        {total}
      </span>
    </button>
  );
}

function taskUnder(target: EventTarget): number | null {
  const task = (target as HTMLElement).dataset.task;
  return task === undefined ? null : Number(task);
}
