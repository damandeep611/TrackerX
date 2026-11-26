"use client";

import { Clock, Info, Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, Well } from "@/components/ui/card";
import { formatDuration } from "@/lib/duration";
import { formatMaybe } from "@/lib/tracker";
import { cn } from "@/lib/utils";
import { MAX_AVAILABLE_MINUTES, type TrackerDaySummary } from "@/types/tracker";
import { DurationField } from "./fields";

const PRESETS = [4, 6, 8, 10];
const STEP = 30;
/** The ruler spans 0–12h; one tick per 30 min, a taller one every 2h. */
const RULER_MINUTES = 12 * 60;

/**
 * "Logged today": a ring (logged on top of planned, against available time)
 * and three small numbers.
 */
export function DayCard({ summary, isToday }: { summary: TrackerDaySummary; isToday: boolean }) {
  const { availableMinutes: available, plannedMinutes: planned, actualMinutes: actual } = summary;
  // Past days without an available time fall back to the plan.
  const target = available ?? planned;
  const free = available === null ? null : available - planned;

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <Clock />
          {isToday ? "Logged today" : "Logged"}
        </CardTitle>
      </CardHeader>
      <Well className="space-y-4 py-4">
        <div className="flex items-center gap-4">
          <Ring logged={actual} planned={planned} target={target} />
          <div className="min-w-0">
            <DurationValue minutes={actual} />
            <p className="mt-1 text-sm text-muted-foreground">
              {available ? `of ${formatDuration(available)} available` : planned ? `of ${formatDuration(planned)} planned` : "logged"}
            </p>
          </div>
        </div>
        <dl className="grid grid-cols-3 gap-2">
          <Stat label="Planned" value={formatMaybe(planned)} />
          <Stat label="Done" value={`${summary.done}/${summary.total}`} />
          <Stat
            label={free !== null && free < 0 ? "Over plan" : "Free"}
            value={free === null ? "—" : formatMaybe(Math.abs(free), "0m")}
          />
        </dl>
      </Well>
      {free !== null && free < 0 && (
        <p className="flex items-start gap-1.5 px-2.5 pb-2 text-xs leading-relaxed text-muted-foreground">
          <Info className="mt-px size-3.5 shrink-0" aria-hidden />
          {formatDuration(-free)} more planned than available. Whatever doesn&apos;t fit can move to tomorrow.
        </p>
      )}
    </Card>
  );
}

/** Logged (solid) over planned (soft) around a track; the target is a full circle. */
function Ring({ logged, planned, target }: { logged: number; planned: number; target: number }) {
  const pct = (m: number) => (target > 0 ? Math.min((m / target) * 100, 100) : 0);
  const label = `${formatDuration(logged)} logged, ${formatDuration(planned)} planned`;
  return (
    <svg viewBox="0 0 100 100" className="size-[88px] shrink-0 -rotate-90" role="img" aria-label={label}>
      <circle cx="50" cy="50" r="42" fill="none" strokeWidth="9" className="stroke-surface-3" />
      {planned > 0 && (
        <circle
          cx="50"
          cy="50"
          r="42"
          fill="none"
          strokeWidth="9"
          strokeLinecap="round"
          pathLength={100}
          strokeDasharray={`${pct(planned)} 100`}
          className="stroke-brand/30"
        />
      )}
      {logged > 0 && (
        <circle
          cx="50"
          cy="50"
          r="42"
          fill="none"
          strokeWidth="9"
          strokeLinecap="round"
          pathLength={100}
          strokeDasharray={`${pct(logged)} 100`}
          className="stroke-brand transition-[stroke-dasharray] duration-500"
        />
      )}
    </svg>
  );
}

/**
 * Time available today: − / + in 30-minute steps, a ruler showing where you
 * are on a 12h day, and one-tap presets. Typing a value works too.
 */
export function AvailableCard({
  available,
  readOnly,
  onChange,
}: {
  available: number | null;
  readOnly?: boolean;
  onChange: (minutes: number | null) => void;
}) {
  const value = available ?? 0;
  const set = (m: number) => onChange(Math.min(Math.max(m, STEP), MAX_AVAILABLE_MINUTES));
  const ticks = RULER_MINUTES / STEP + 1;
  const marker = Math.min(value, RULER_MINUTES) / RULER_MINUTES;

  return (
    <Card className="bg-surface-2 dark:bg-background">
      <p className="pt-2 text-center text-xs text-muted-foreground">
        {available === null ? "How much time do you have today?" : "Time available today"}
      </p>
      <div className="flex items-center justify-between px-2 pt-2">
        <Button
          variant="secondary"
          size="icon"
          className="size-11 rounded-full bg-surface-3 hover:bg-border-strong"
          aria-label="30 minutes less"
          disabled={readOnly || value <= STEP}
          onClick={() => set(value - STEP)}
        >
          <Minus />
        </Button>
        <DurationField
          value={available}
          onCommit={onChange}
          max={MAX_AVAILABLE_MINUTES}
          readOnly={readOnly}
          placeholder="—"
          aria-label="Available time today"
          className="h-14 w-40 text-center text-[40px] leading-none font-medium tracking-tight"
        />
        <Button
          variant="secondary"
          size="icon"
          className="size-11 rounded-full bg-surface-3 hover:bg-border-strong"
          aria-label="30 minutes more"
          disabled={readOnly || value >= MAX_AVAILABLE_MINUTES}
          onClick={() => set(value + STEP)}
        >
          <Plus />
        </Button>
      </div>

      <div aria-hidden className="relative mx-3 mt-3 flex h-6 items-center justify-between">
        {Array.from({ length: ticks }, (_, i) => (
          <span key={i} className={cn("w-px bg-border-strong", i % 4 === 0 ? "h-4" : "h-2.5")} />
        ))}
        {available !== null && (
          <span
            className="absolute top-0 h-6 w-0.5 -translate-x-1/2 rounded-full bg-success transition-[left] duration-300"
            style={{ left: `${marker * 100}%` }}
          />
        )}
      </div>

      <div className="grid grid-cols-4 gap-1.5 px-2 pt-3 pb-2">
        {PRESETS.map((h) => {
          const active = available === h * 60;
          return (
            <button
              key={h}
              type="button"
              disabled={readOnly}
              aria-pressed={active}
              onClick={() => onChange(h * 60)}
              className={cn(
                "tabular h-9 rounded-full text-sm transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring disabled:opacity-50",
                active
                  ? "bg-foreground text-background"
                  : "bg-surface-3 text-muted-foreground enabled:hover:text-foreground"
              )}
            >
              {h}h
            </button>
          );
        })}
      </div>
    </Card>
  );
}

/** "4h 15m" as big mono numbers with small muted units, like MetricValue. */
function DurationValue({ minutes }: { minutes: number }) {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  const parts: [number, string][] = h ? (m ? [[h, "h"], [m, "m"]] : [[h, "h"]]) : [[m, "m"]];
  return (
    <span className="flex items-baseline gap-1.5 text-foreground">
      {parts.map(([n, u]) => (
        <span key={u} className="flex items-baseline gap-0.5">
          <span className="tabular text-[28px] leading-none font-medium">{n}</span>
          <span className="text-sm text-muted-foreground">{u}</span>
        </span>
      ))}
    </span>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-lg bg-surface-3/60 px-2.5 py-2">
      <dt className="text-[11px] text-subtle-foreground">{label}</dt>
      <dd className="tabular truncate text-sm font-medium text-foreground">{value}</dd>
    </div>
  );
}
