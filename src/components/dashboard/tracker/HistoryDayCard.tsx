"use client";

import { Lightbulb } from "lucide-react";
import { motion } from "motion/react";
import { Button } from "@/components/ui/button";
import { formatClock, type DialMode } from "@/lib/day-clock";
import { historyEntries, loggedOn, type HistoryDay, type HistoryEntry, type HistoryFilter } from "@/lib/history";
import { listItem, stagger } from "@/lib/motion";
import { formatMaybe } from "@/lib/tracker";
import { cn } from "@/lib/utils";

/** A skill as History names and colours it. */
export interface HistorySkill {
  id: string;
  name: string;
  /** Null for time with no skill. */
  color: string | null;
}

/** One day: what was logged against what was set aside, its tasks, and what was learned. */
export function HistoryDayCard({
  line,
  title,
  week,
  filter,
  skills,
  mode,
  hot,
  onPoint,
  onOpenDay,
  hint,
  className,
}: {
  line: HistoryDay;
  title: string;
  week: string;
  filter: HistoryFilter;
  skills: ReadonlyMap<string, HistorySkill>;
  mode: DialMode;
  /** The task pointed at, here or in the day's bar. */
  hot: number | null;
  onPoint: (task: number | null) => void;
  onOpenDay: () => void;
  /** Left of "Open day". */
  hint?: React.ReactNode;
  className?: string;
}) {
  const { day } = line;
  const { worked, untouched } = historyEntries(line);
  const all = day?.actualMinutes ?? 0;
  const skill = filter === null ? null : skills.get(filter);

  return (
    <section
      aria-label={title}
      data-day-detail
      className={cn("flex flex-col overflow-hidden rounded-2xl border border-border bg-card p-1.5 shadow-panel", className)}
    >
      <motion.div key={line.date} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} className="px-3.5 pt-3 pb-4">
        <p className="text-[13px] text-muted-foreground">{week}</p>
        <h2 className="text-xl leading-tight font-semibold tracking-tight text-foreground">{title}</h2>
        <p className="mt-2.5 flex flex-wrap items-baseline gap-x-2">
          <span className="tabular text-2xl text-foreground">{formatMaybe(loggedOn(line, filter), "0m")}</span>
          <span className="min-w-0 text-[13px] text-muted-foreground">
            {skill ? `${skill.name}, ${formatMaybe(all, "0m")} in all` : day && against(day)}
          </span>
        </p>
      </motion.div>

      <div className="custom-scrollbar min-h-0 overflow-y-auto rounded-xl border border-border/60 bg-surface-2 p-2">
        {day ? (
          <motion.ul key={line.date} variants={stagger(0.03)} initial="hidden" animate="show" onPointerLeave={() => onPoint(null)}>
            {worked.map((t) => (
              <Entry key={t.task} entry={t} skills={skills} filter={filter} mode={mode} hot={hot === t.task} onPoint={() => onPoint(t.task)} />
            ))}
            {worked.length > 0 && untouched.length > 0 && <li className="mx-2 my-2 border-t border-border" aria-hidden />}
            {untouched.map((t) => (
              <Entry key={t.task} entry={t} skills={skills} filter={filter} mode={mode} hot={false} onPoint={() => onPoint(null)} />
            ))}
          </motion.ul>
        ) : (
          <p className="px-2 py-4 text-[13px] text-muted-foreground">Nothing planned or logged. A day off.</p>
        )}
        {day?.learned && (
          <p className="mx-2 mt-2 mb-1 flex gap-2 text-[13px] leading-relaxed text-muted-foreground">
            <Lightbulb className="mt-[3px] size-3.5 shrink-0 text-chart-3" aria-label="Learned" />
            <span className="min-w-0 break-words whitespace-pre-line">{day.learned}</span>
          </p>
        )}
      </div>

      <div className="flex min-h-12 items-center justify-between gap-3 px-2.5 pt-1.5 text-xs text-muted-foreground">
        <span>{hint}</span>
        <Button variant="outline" size="sm" onClick={onOpenDay}>
          Open day
        </Button>
      </div>
    </section>
  );
}

const against = (day: { availableMinutes: number | null; plannedMinutes: number }) =>
  day.availableMinutes
    ? `of ${formatMaybe(day.availableMinutes)} set aside`
    : day.plannedMinutes > 0
      ? `of ${formatMaybe(day.plannedMinutes)} planned`
      : "logged";

function Entry({
  entry,
  skills,
  filter,
  mode,
  hot,
  onPoint,
}: {
  entry: HistoryEntry;
  skills: ReadonlyMap<string, HistorySkill>;
  filter: HistoryFilter;
  mode: DialMode;
  hot: boolean;
  onPoint: () => void;
}) {
  const skill = skills.get(entry.skill);
  const color = skill?.color ?? "var(--subtle-foreground)";
  const aside = filter !== null && entry.skill !== filter;
  return (
    <motion.li variants={listItem}>
      <div
        onPointerEnter={onPoint}
        className={cn(
          "flex gap-2.5 rounded-lg px-2 py-[7px] text-[13px] transition-[background-color,opacity] duration-200 hover:bg-surface-3",
          hot && "bg-surface-3",
          aside && "opacity-40"
        )}
      >
        <span className="tabular w-[4.25rem] shrink-0 text-xs leading-5 whitespace-nowrap text-muted-foreground">
          {entry.at !== null ? formatClock(entry.at, mode) : entry.minutes === 0 ? (entry.done ? "Done" : "Not done") : ""}
        </span>
        {/* Filled = finished, a ring = still open. */}
        <span
          className="mt-1.5 size-2 shrink-0 rounded-full"
          style={entry.done ? { background: color } : { boxShadow: `inset 0 0 0 1.5px ${color}` }}
          title={entry.done ? "Finished" : "Not finished"}
        />
        <span className={cn("line-clamp-3 min-w-0 flex-1 leading-5 break-words", entry.minutes > 0 ? "text-foreground" : "text-muted-foreground")}>
          {entry.title}
          <span className="sr-only">
            , {skill?.color ? skill.name : "no skill"}, {entry.done ? "finished" : "not finished"}
          </span>
        </span>
        <span className={cn("tabular shrink-0 leading-5", entry.minutes > 0 ? "font-medium text-foreground" : "text-xs text-subtle-foreground")}>
          {entry.minutes > 0 ? formatMaybe(entry.minutes) : formatMaybe(entry.estimate, "")}
        </span>
      </div>
    </motion.li>
  );
}
