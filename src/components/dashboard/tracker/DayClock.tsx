"use client";

import { useEffect, useRef } from "react";
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { ease } from "@/lib/motion";
import { DIAL_SPAN, formatClock, minuteToAngle, type ClockSegment, type DialMode } from "@/lib/day-clock";
import { cn } from "@/lib/utils";
import { pointsAt } from "./task-focus";

type DayClockProps = {
  segments: ClockSegment[];
  start: number;
  available: number | null;
  hasWindow: boolean;
  nowMinute: number | null;
  isPast: boolean;
  mode: DialMode;
  /** How the now pill writes the time (the dial can be 24h while times read 12h). */
  timeMode: DialMode;
  /** The task each segment's `task` index stands for. */
  taskIds: string[];
  /** Only this task's time stays bright. */
  focusedId: string | null;
  ariaLabel: string;
  className?: string;
};

/*
 * A clock face: hour numbers inside the ring and a real hand from the centre,
 * so "where is now" reads like a watch. The ring is SVG; every piece of text
 * (hour numbers, the now pill) is HTML placed over it by percentage, so it
 * stays crisp and never scales below 11px. The thin outer line is the window.
 */
const VW = 300;
const VH = 236;
const CX = 150;
const CY = 118;
const R = 94;
const STROKE = 13;

/** The hour number this close (degrees) to the hand is drawn brighter. */
const NEAR_HAND = 16;

/** Drawing the whole ring once, when Today opens (seconds). */
const DRAW_IN = 0.8;

function polar(angleDeg: number, radius: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: CX + radius * Math.cos(rad), y: CY + radius * Math.sin(rad) };
}

/** Position over the SVG box in % (the box scales with the card). */
function place(angleDeg: number, radius: number) {
  const p = polar(angleDeg, radius);
  return { left: `${((p.x / VW) * 100).toFixed(3)}%`, top: `${((p.y / VH) * 100).toFixed(3)}%` };
}

function arcPath(m1: number, m2: number, mode: DialMode, radius = R): string {
  const span = DIAL_SPAN[mode];
  const clamped = Math.min(Math.max(m2 - m1, 0), span - 0.1);
  const a1 = minuteToAngle(m1, mode);
  const sweep = (clamped / span) * 360;
  const p1 = polar(a1, radius);
  const p2 = polar(a1 + sweep, radius);
  const largeArc = sweep > 180 ? 1 : 0;
  return `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A ${radius} ${radius} 0 ${largeArc} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
}

/**
 * One segment of the ring. It draws in from its start when it first shows; when
 * its minutes change (time logged, a task done) both ends glide to the new spot.
 */
function Arc({
  from,
  to,
  delay,
  mode,
  stroke,
  opacity,
  lit,
  taskId,
}: {
  from: number;
  to: number;
  /** Seconds before it draws in, so the ring fills clockwise. */
  delay: number;
  mode: DialMode;
  stroke: string;
  opacity: number;
  lit: boolean;
  taskId: string;
}) {
  const reduce = useReducedMotion();
  const start = useMotionValue(from);
  const end = useMotionValue(from);
  const drawn = useRef(false);
  useEffect(() => {
    const opts = { duration: reduce ? 0 : drawn.current ? 0.6 : 0.45, ease: ease.out };
    const a = animate(start, from, opts);
    const b = animate(end, to, { ...opts, delay: drawn.current || reduce ? 0 : delay });
    const done = setTimeout(() => (drawn.current = true), reduce ? 0 : delay * 1000);
    return () => {
      clearTimeout(done);
      a.stop();
      b.stop();
    };
  }, [from, to, delay, start, end, reduce]);
  const d = useTransform(() => arcPath(start.get(), end.get(), mode));
  // Nothing to see before it starts drawing (a round cap would show as a dot).
  const visibility = useTransform(() => (end.get() - start.get() < 0.5 ? "hidden" : "visible"));
  return (
    <motion.path
      d={d}
      {...pointsAt(taskId)}
      stroke={stroke}
      strokeOpacity={opacity}
      strokeWidth={lit ? STROKE + 3 : STROKE}
      strokeLinecap="round"
      fill="none"
      style={{ visibility, transition: "stroke 0.3s ease-out, stroke-opacity 0.2s ease-out, stroke-width 0.2s ease-out" }}
    />
  );
}

/** The hand sweeps from the window's start to now when Today opens, then follows the minutes. */
function Hand({ minute, sweepFrom, mode }: { minute: number; sweepFrom: number; mode: DialMode }) {
  const reduce = useReducedMotion();
  const at = useMotionValue(sweepFrom);
  useEffect(() => {
    const a = animate(at, minute, { duration: reduce ? 0 : DRAW_IN, ease: ease.out });
    return () => a.stop();
  }, [at, minute, reduce]);
  const d = useTransform(() => {
    const angle = minuteToAngle(at.get(), mode);
    const tail = polar(angle + 180, 10);
    const tip = polar(angle, R - 13);
    return `M ${tail.x.toFixed(2)} ${tail.y.toFixed(2)} L ${tip.x.toFixed(2)} ${tip.y.toFixed(2)}`;
  });
  return <motion.path d={d} stroke="var(--foreground)" strokeWidth={2.75} strokeLinecap="round" />;
}

function angleGap(a: number, b: number): number {
  return Math.abs(((((a - b) % 360) + 540) % 360) - 180);
}

/** Twelve numbers on the face: 1–12, or every other hour on the 24h dial (00, 02 … 22). */
const FACE: Record<DialMode, { angle: number; text: string }[]> = {
  "12h": Array.from({ length: 12 }, (_, i) => ({ angle: (i + 1) * 30, text: String(i + 1) })),
  "24h": Array.from({ length: 12 }, (_, i) => ({ angle: i * 30, text: String(i * 2).padStart(2, "0") })),
};

/** Colour by state: `success` done, the app color in progress, grey planned, amber past the window. */
function segmentStyle(seg: ClockSegment, isPast: boolean): { stroke: string; opacity: number } {
  if (seg.over) return { stroke: "var(--warning)", opacity: seg.kind === "logged" ? 1 : 0.45 };
  if (seg.kind === "planned") return { stroke: "var(--muted-foreground)", opacity: isPast ? 0.3 : 0.45 };
  return { stroke: seg.done ? "var(--success)" : "var(--brand-fill)", opacity: 1 };
}

export function DayClock({
  segments,
  start,
  available,
  hasWindow,
  nowMinute,
  isPast,
  mode,
  timeMode,
  taskIds,
  focusedId,
  ariaLabel,
  className,
}: DayClockProps) {
  const showWindow = hasWindow && available !== null && available > 0;
  const windowEnd = available !== null ? start + available : start;

  const effectiveNow =
    nowMinute !== null && !isPast
      ? showWindow && windowEnd > 1440 && nowMinute < start
        ? nowMinute + 1440
        : nowMinute
      : null;

  const nowAngle = effectiveNow !== null ? minuteToAngle(effectiveNow, mode) : null;
  const pill = nowAngle !== null ? place(nowAngle, R + 13) : null;
  const dimmed = focusedId !== null && segments.some((s) => taskIds[s.task] === focusedId);
  const first = segments[0]?.from ?? 0;

  return (
    <div className={cn("w-full max-w-[300px]", className)}>
      <div className="relative" role="img" aria-label={ariaLabel}>
        <svg viewBox={`0 0 ${VW} ${VH}`} className="block h-auto w-full" aria-hidden="true">
          <circle cx={CX} cy={CY} r={R} stroke="var(--surface-3)" strokeWidth={STROKE} fill="none" />

          {showWindow && (
            <path
              d={arcPath(start, windowEnd, mode, R + 11)}
              stroke="var(--muted-foreground)"
              strokeOpacity={0.7}
              strokeWidth={1.5}
              strokeLinecap="round"
              fill="none"
            />
          )}

          {segments.map((seg, i) => {
            const minutes = seg.to - seg.from;
            if (minutes < 5) return null;
            // Pulled in by the round caps, so neighbours don't overlap; a short entry becomes a dot.
            const inset = Math.min(mode === "12h" ? 9 : 18, (minutes - 1) / 2);
            const s1 = seg.from + inset;
            const s2 = seg.to - inset;
            const { stroke, opacity } = segmentStyle(seg, isPast);
            // Keyed by place + mode: a mode switch redraws, a time change glides.
            const taskId = taskIds[seg.task];
            const lit = taskId === focusedId;
            return (
              <Arc
                key={`${mode}-${i}`}
                from={s1}
                to={s2}
                delay={0.1 + Math.min(1, (seg.from - first) / 720) * DRAW_IN}
                mode={mode}
                stroke={lit && seg.kind === "planned" && !seg.over ? "var(--foreground)" : stroke}
                opacity={lit ? 1 : dimmed ? Math.min(opacity, 0.16) : opacity}
                lit={lit}
                taskId={taskId}
              />
            );
          })}

          {effectiveNow !== null && <Hand minute={effectiveNow} sweepFrom={Math.min(start, effectiveNow)} mode={mode} />}
          <circle cx={CX} cy={CY} r={6} fill="var(--foreground)" />
          <circle cx={CX} cy={CY} r={2.5} fill="var(--surface-2)" />
        </svg>

        <div aria-hidden="true">
          {FACE[mode].map(({ angle, text }) => {
            const pos = place(angle, R - 24);
            // The number by the hand is brighter and sits on a patch of the well, so the hand passes behind it.
            const near = nowAngle !== null && angleGap(angle, nowAngle) < NEAR_HAND;
            return (
              <span
                key={text}
                className={cn(
                  "tabular pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 leading-none",
                  near
                    ? "rounded-sm bg-surface-2 px-0.5 text-[12.5px] font-semibold text-foreground"
                    : "text-[11px] text-subtle-foreground"
                )}
                style={{ left: pos.left, top: pos.top }}
              >
                {text}
              </span>
            );
          })}

          {pill && effectiveNow !== null && (
            <span
              className="tabular pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground px-2 py-0.5 text-xs font-medium whitespace-nowrap text-background"
              style={{ left: pill.left, top: pill.top }}
            >
              {formatClock(effectiveNow, timeMode)}
            </span>
          )}

        </div>
      </div>
    </div>
  );
}

/** What the ring's colours mean. The card swaps it for the task being pointed at. */
export function DialLegend({ hasOver }: { hasOver: boolean }) {
  return (
    <ul className="flex flex-wrap justify-center gap-x-3.5 gap-y-1" aria-label="Legend">
      <LegendItem color="var(--success)" label="Done" />
      <LegendItem color="var(--brand-fill)" label="In progress" />
      <LegendItem color="color-mix(in oklch, var(--muted-foreground) 45%, transparent)" label="Planned" />
      {hasOver && <LegendItem color="var(--warning)" label="Past your window" />}
    </ul>
  );
}

function LegendItem({ color, label }: { color: string; label: string }) {
  return (
    <li className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
      <span aria-hidden className="size-2 rounded-full" style={{ background: color }} />
      {label}
    </li>
  );
}
