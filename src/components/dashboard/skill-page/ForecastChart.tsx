"use client";

import { useState } from "react";
import { useDrawIn } from "@/hooks/useDrawIn";
import { dayMonth, hoursInWords, paceInWords } from "@/lib/forecast";
import { HISTORY_WEEKS, type SkillHistory } from "@/lib/insights";
import { shiftDate } from "@/lib/tracker";
import { cn } from "@/lib/utils";

/** Weeks drawn after this one. */
const AHEAD = 20;
/** The same with nothing to draw there, only a word. */
const AHEAD_EMPTY = 6;
const MIN_PAST = 6;

/** What comes after this week: columns toward the target, or a word in their place; null = the past only. */
export type Ahead =
  | { kind: "weeks"; weeklyMinutes: number; /** Total minutes at the end of week `n` from now. */ totalAt: (n: number) => number; finishWeek: number | null; hint: string }
  | { kind: "empty"; label: string; warn?: boolean }
  | null;

/**
 * Two readings of the same weeks (7-day blocks ending today) on one time axis: a line
 * with the hours of each week, and under it columns with the total climbing to the
 * target. Past columns are filled, the ones still to come are a dotted outline.
 * `lit` marks the part of every past column that belongs to the task or tag pointed at.
 */
export function ForecastChart({
  history,
  totalMinutes,
  targetHours,
  today,
  color,
  ahead,
  lit,
}: {
  history: Pick<SkillHistory, "weeks">;
  totalMinutes: number;
  targetHours: number;
  today: string;
  color: string;
  ahead: Ahead;
  /** Minutes by the end of each past week, and the colour to show them in. */
  lit: { totals: number[]; color: string } | null;
}) {
  const [picked, setPicked] = useState<number | null>(null);
  const [drawRef, play, delay] = useDrawIn<HTMLDivElement>();

  // Empty weeks before the first time aren't drawn (a few stay, so a new skill has a start to climb from).
  const all = history.weeks;
  const before = totalMinutes - all.reduce((s, w) => s + w.minutes, 0);
  const firstBusy = before > 0 ? 0 : all.findIndex((w) => w.minutes > 0);
  const busy = firstBusy < 0 ? 0 : HISTORY_WEEKS - firstBusy + 1;
  const past = ahead === null ? HISTORY_WEEKS : Math.min(HISTORY_WEEKS, Math.max(MIN_PAST, busy));
  const skipped = HISTORY_WEEKS - past;
  const weeks = all.slice(skipped);

  const totals: number[] = [];
  let running = before + all.slice(0, skipped).reduce((s, w) => s + w.minutes, 0);
  for (const w of weeks) totals.push((running += w.minutes));

  const target = targetHours * 60;
  const top = Math.max(target, totalMinutes, 1);
  const count = past + (ahead === null ? 0 : ahead.kind === "weeks" ? AHEAD : AHEAD_EMPTY);
  const finish = ahead?.kind === "weeks" && ahead.finishWeek !== null ? past - 1 + ahead.finishWeek : null;
  const weekly = ahead?.kind === "weeks" ? ahead.weeklyMinutes : 0;

  const x = (i: number) => ((i + 0.5) / count) * 100;
  const busiest = Math.max(...weeks.map((w) => w.minutes), weekly, 1);
  const y = (minutes: number) => 100 - (minutes / (busiest * 1.2)) * 100;
  const line = weeks.map((w, i) => `${x(i)},${y(w.minutes)}`).join("L");
  const futureEnd = Math.min(count - 1, finish ?? count - 1);
  const totalAt = (i: number) => (ahead?.kind === "weeks" ? Math.min(target, ahead.totalAt(i - past + 1)) : 0);
  const endOf = (i: number) => shiftDate(today, (i - past + 1) * 7);

  /** A week's hours are written at the busy ones and now, or only at the week pointed at. */
  const labelled = (i: number) => {
    if (picked !== null) return picked === i;
    if (i === past - 1) return true;
    const m = weeks[i].minutes;
    return i < past - 2 && m > busiest * 0.3 && m >= (weeks[i - 1]?.minutes ?? 0) && m > weeks[i + 1].minutes;
  };

  const summary =
    `${hoursInWords(totalMinutes)} of ${targetHours}h. Hours a week, oldest first: ` +
    weeks.map((w) => paceInWords(w.minutes).replace("under 1m", "none")).join(", ");

  return (
    <div onPointerLeave={() => setPicked(null)}>
      <p className="flex min-h-5 flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted-foreground">
        {picked === null ? (
          <>
            <span className="flex items-center gap-2">
              <span aria-hidden className="h-0.5 w-4 rounded-full bg-foreground" />
              Hours each week
            </span>
            <span className="flex items-center gap-2">
              <span aria-hidden className="h-3 w-2.5 rounded-[3px]" style={{ background: color }} />
              Total
            </span>
            {ahead?.kind === "weeks" && (
              <span className="flex items-center gap-2">
                <span aria-hidden className="h-3 w-2.5 rounded-[3px] border-[1.5px] border-dotted" style={{ borderColor: color }} />
                Still to come
              </span>
            )}
          </>
        ) : picked < past ? (
          <span>
            {dayMonth(weeks[picked].start)} to {picked === past - 1 ? "today" : dayMonth(weeks[picked].end)}:{" "}
            <span className="text-foreground">{weeks[picked].minutes > 0 ? hoursInWords(weeks[picked].minutes) : "nothing"}</span>,{" "}
            {hoursInWords(totals[picked])} in total
          </span>
        ) : ahead?.kind === "weeks" ? (
          <span>
            {finish !== null && picked > finish ? (
              "Done before this"
            ) : (
              <>
                By {dayMonth(endOf(picked))}: <span className="text-foreground">{hoursInWords(totalAt(picked))}</span> {ahead.hint}
              </>
            )}
          </span>
        ) : (
          <span>{ahead?.label}</span>
        )}
      </p>

      <div ref={drawRef} style={play} role="img" aria-label={summary} className="relative mt-4">
        {/* Hours each week */}
        <div className="pointer-events-none relative h-24">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden className="tint-in absolute inset-0 size-full overflow-visible">
            <path d={`M${x(0)},100L${line}L${x(past - 1)},100Z`} className="fill-foreground/5" />
            <path d={`M${line}`} fill="none" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" className="stroke-foreground" />
            {weekly > 0 && (
              <path
                d={`M${x(past - 1)},${y(weekly)}L${x(futureEnd)},${y(weekly)}`}
                fill="none"
                strokeWidth={2}
                strokeDasharray="1 6"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
                className="stroke-muted-foreground"
              />
            )}
          </svg>
          {weeks.map((w, i) => (
            <span key={w.start} aria-hidden>
              <span
                className={cn(
                  "absolute size-[7px] -translate-1/2 rounded-full outline-2 outline-card transition-[scale] duration-200",
                  i === past - 1 ? "border-2 border-foreground bg-card" : "bg-foreground",
                  picked === i && "scale-150",
                  // Close together on phones: only now, and the one pointed at.
                  i !== past - 1 && picked !== i && "max-sm:hidden"
                )}
                style={{ left: `${x(i)}%`, top: `${y(w.minutes)}%` }}
              />
              {labelled(i) && (w.minutes > 0 || picked === i) && (
                <span
                  className={cn("tabular absolute -translate-x-1/2 -translate-y-[165%] text-[11px] whitespace-nowrap text-muted-foreground", picked === null && i !== past - 1 && "max-sm:hidden")}
                  style={{ left: `${x(i)}%`, top: `${y(w.minutes)}%` }}
                >
                  {w.minutes > 0 ? paceInWords(w.minutes) : "0"}
                </span>
              )}
            </span>
          ))}
          {weekly > 0 && (
            <span
              aria-hidden
              className="tabular absolute -translate-y-[130%] pl-2 text-xs whitespace-nowrap text-muted-foreground"
              style={{ left: `${x(past)}%`, top: `${y(weekly)}%` }}
            >
              {paceInWords(weekly)} a week
            </span>
          )}
        </div>

        {/* The total, week by week */}
        <div className="relative mt-4 flex h-36 items-end">
          <span aria-hidden className="pointer-events-none absolute inset-x-0 border-t border-dashed border-border-strong" style={{ bottom: `${(target / top) * 100}%` }} />
          {Array.from({ length: count }, (_, i) => {
            const isPast = i < past;
            const empty = ahead?.kind === "empty" && !isPast;
            const after = !isPast && finish !== null && i > finish;
            const value = isPast ? totals[i] : empty || after ? 0 : totalAt(i);
            const height = `${(value / top) * 100}%`;
            return (
              <div
                key={i}
                aria-hidden
                className="relative flex h-full flex-1 items-end justify-center px-px sm:px-0.5"
                onPointerEnter={(e) => e.pointerType !== "touch" && setPicked(i)}
                onClick={() => setPicked((p) => (p === i ? null : i))}
              >
                {/* The band reaches up over the line, so both read as one week. */}
                <span
                  className={cn(
                    "absolute inset-x-0 -top-28 bottom-0 rounded-md transition-colors duration-150",
                    picked === i && !empty && "bg-foreground/6"
                  )}
                />
                {value > 0 ? (
                  <span
                    className={cn(
                      "relative block min-h-1 w-full max-w-12 rounded-[4px] transition-[height,opacity] duration-300 ease-out",
                      isPast ? "bar-in" : "tint-in border-[1.5px] border-dotted"
                    )}
                    style={{
                      height,
                      ...(isPast ? { background: color, opacity: lit ? 0.3 : 1 } : { borderColor: color }),
                      ...delay(isPast ? i * 0.03 : 0.35 + (i - past) * 0.02),
                    }}
                  />
                ) : (
                  !empty && <span className="relative block h-[3px] w-full max-w-12 rounded-full bg-surface-3" />
                )}
                {isPast && lit && lit.totals[skipped + i] > 0 && (
                  <span
                    className="absolute inset-x-px bottom-0 mx-auto max-w-12 rounded-[4px] sm:inset-x-0.5"
                    style={{ height: `${(lit.totals[skipped + i] / top) * 100}%`, background: lit.color }}
                  />
                )}
                {i === finish && finish < count && (
                  <span className="tabular pointer-events-none absolute z-10 -translate-y-1/2 rounded-full bg-foreground px-1.5 text-[11px] leading-[1.1rem] whitespace-nowrap text-background" style={{ top: `${100 - (target / top) * 100}%` }}>
                    {targetHours.toLocaleString("en-US")}h
                  </span>
                )}
              </div>
            );
          })}
          {ahead?.kind === "empty" && (
            <p
              className={cn(
                "pointer-events-none absolute inset-y-0 right-0 ml-1.5 grid place-items-center rounded-xl border-[1.5px] border-dotted border-border-strong px-2 text-center text-[13px]",
                ahead.warn ? "text-warning" : "text-muted-foreground"
              )}
              style={{ left: `${(past / count) * 100}%` }}
            >
              {ahead.label}
            </p>
          )}
        </div>

        <div aria-hidden className="relative mt-1.5 h-5 text-[11px] text-subtle-foreground">
          {Array.from({ length: count }, (_, i) => {
            if (i === 0 || i === past - 1 || endOf(i).slice(5, 7) === endOf(i - 1).slice(5, 7)) return null;
            const near = Math.abs(i - (past - 1));
            return (
              <span
                key={i}
                className={cn("absolute -translate-x-1/2", near < 2 && "hidden", near < 5 && "max-sm:hidden")}
                style={{ left: `${x(i)}%` }}
              >
                {dayMonth(endOf(i)).split(" ")[1]}
              </span>
            );
          })}
          <span className="absolute -translate-x-1/2 font-medium text-foreground" style={{ left: `${x(past - 1)}%` }}>
            now
          </span>
        </div>
      </div>
      {ahead?.kind === "weeks" && (finish === null || finish >= count) && (
        <p className="text-right text-xs text-muted-foreground">{targetHours.toLocaleString("en-US")}h is past the edge of this chart.</p>
      )}
    </div>
  );
}
