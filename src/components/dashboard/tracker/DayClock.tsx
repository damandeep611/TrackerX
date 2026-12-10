"use client";

import { useEffect } from "react";
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { RollingText } from "@/components/ui/metric";
import { ease } from "@/lib/motion";
import { DIAL_SPAN, formatClock, minuteToAngle, type ClockSegment, type DialMode } from "@/lib/day-clock";
import { formatDuration } from "@/lib/duration";
import { cn } from "@/lib/utils";

type DayClockProps = {
  segments: ClockSegment[];
  start: number;
  available: number | null;
  hasWindow: boolean;
  nowMinute: number | null;
  isPast: boolean;
  mode: DialMode;
  centerValue: string;
  centerLabel: string;
  ariaLabel: string;
};

/*
 * The ring is drawn in SVG; every piece of text (window start/end, the now
 * pill, the few hour numbers, the centre) is HTML placed over it by
 * percentage, so it stays crisp and never scales below 11px.
 */
const VW = 380;
const VH = 300;
const CX = 190;
const CY = 150;
const R = 94;
const STROKE = 14;

/** Hour numbers closer than this (degrees) to a time stamp are hidden. */
const LABEL_CLEARANCE = 32;

function polar(angleDeg: number, radius: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: CX + radius * Math.cos(rad), y: CY + radius * Math.sin(rad) };
}

/** Position over the SVG box in % (the box scales with the card). */
function place(angleDeg: number, radius: number) {
  const p = polar(angleDeg, radius);
  return { left: `${(p.x / VW) * 100}%`, top: `${(p.y / VH) * 100}%`, x: p.x };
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
 * One segment of the ring. When its minutes change (time logged, a task done)
 * both ends glide to the new spot instead of jumping.
 */
function Arc({
  from,
  to,
  mode,
  stroke,
  opacity,
}: {
  from: number;
  to: number;
  mode: DialMode;
  stroke: string;
  opacity: number;
}) {
  const reduce = useReducedMotion();
  const start = useMotionValue(from);
  const end = useMotionValue(to);
  useEffect(() => {
    const opts = { duration: reduce ? 0 : 0.6, ease: ease.out };
    const a = animate(start, from, opts);
    const b = animate(end, to, opts);
    return () => {
      a.stop();
      b.stop();
    };
  }, [from, to, start, end, reduce]);
  const d = useTransform(() => arcPath(start.get(), end.get(), mode));
  return (
    <motion.path
      d={d}
      stroke={stroke}
      strokeOpacity={opacity}
      strokeWidth={STROKE}
      strokeLinecap="round"
      fill="none"
      style={{ transition: "stroke 0.3s ease-out" }}
    />
  );
}

function angleGap(a: number, b: number): number {
  return Math.abs(((((a - b) % 360) + 540) % 360) - 180);
}

const QUARTERS: Record<DialMode, { angle: number; text: string }[]> = {
  "24h": [
    { angle: 0, text: "00" },
    { angle: 90, text: "06" },
    { angle: 180, text: "12" },
    { angle: 270, text: "18" },
  ],
  "12h": [
    { angle: 0, text: "12" },
    { angle: 90, text: "3" },
    { angle: 180, text: "6" },
    { angle: 270, text: "9" },
  ],
};

/** Colour by state: green done, blue in progress, grey planned, amber past the window. */
function segmentStyle(seg: ClockSegment, isPast: boolean): { stroke: string; opacity: number } {
  if (seg.over) return { stroke: "var(--warning)", opacity: seg.kind === "logged" ? 1 : 0.45 };
  if (seg.kind === "planned") return { stroke: "var(--muted-foreground)", opacity: isPast ? 0.3 : 0.45 };
  return { stroke: seg.done ? "var(--success)" : "var(--brand)", opacity: 1 };
}

/** A time label just outside the ring, pushed away from the dial so it never covers it. */
function Stamp({ angle, time, caption }: { angle: number; time: string; caption: string }) {
  const pos = place(angle, R + 30);
  const side = pos.x > CX + 12 ? "right" : pos.x < CX - 12 ? "left" : "middle";
  return (
    <span
      className={cn(
        "pointer-events-none absolute flex -translate-y-1/2 flex-col leading-tight whitespace-nowrap",
        side === "right" && "items-start",
        side === "left" && "-translate-x-full items-end",
        side === "middle" && "-translate-x-1/2 items-center"
      )}
      style={{ left: pos.left, top: pos.top }}
    >
      <span className="tabular text-[13px] font-medium text-foreground">{time}</span>
      <span className="text-[11px] text-muted-foreground">{caption}</span>
    </span>
  );
}

export function DayClock({
  segments,
  start,
  available,
  hasWindow,
  nowMinute,
  isPast,
  mode,
  centerValue,
  centerLabel,
  ariaLabel,
}: DayClockProps) {
  const showWindow = hasWindow && available !== null && available > 0;
  const windowEnd = available !== null ? start + available : start;

  const effectiveNow =
    nowMinute !== null && !isPast
      ? showWindow && windowEnd > 1440 && nowMinute < start
        ? nowMinute + 1440
        : nowMinute
      : null;

  const startAngle = minuteToAngle(start, mode);
  const endAngle = minuteToAngle(windowEnd, mode);
  const nowAngle = effectiveNow !== null ? minuteToAngle(effectiveNow, mode) : null;
  // A full 12h window on the 12h dial starts and ends at the same spot: one stamp says both.
  const sameSpot = showWindow && angleGap(startAngle, endAngle) < 24;

  const stampAngles = [
    ...(showWindow ? [startAngle, endAngle] : []),
    ...(nowAngle !== null ? [nowAngle] : []),
  ];
  const hourLabels = QUARTERS[mode].filter(({ angle }) =>
    stampAngles.every((a) => angleGap(angle, a) >= LABEL_CLEARANCE)
  );

  const tickCount = mode === "24h" ? 24 : 12;
  const hasOver = segments.some((s) => s.over);
  const pill = nowAngle !== null ? place(nowAngle, R + 34) : null;

  return (
    <div className="w-full max-w-[380px]">
      <div className="relative" role="img" aria-label={ariaLabel}>
        <svg viewBox={`0 0 ${VW} ${VH}`} className="block h-auto w-full" aria-hidden="true">
          <circle cx={CX} cy={CY} r={R} stroke="var(--surface-3)" strokeWidth={STROKE} fill="none" />

          {showWindow && (
            <path
              d={arcPath(start, windowEnd, mode, R + 13)}
              stroke="var(--muted-foreground)"
              strokeOpacity={0.6}
              strokeWidth={2}
              strokeLinecap="round"
              fill="none"
            />
          )}

          {Array.from({ length: tickCount }, (_, i) => {
            const a = (i / tickCount) * 360;
            const p1 = polar(a, R + 9);
            const p2 = polar(a, R + 12);
            return (
              <line key={i} x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke="var(--border-strong)" strokeWidth={1.5} />
            );
          })}

          {segments.map((seg, i) => {
            const s1 = seg.from + 3;
            const s2 = seg.to - 3;
            if (s2 - s1 < 7) return null;
            const { stroke, opacity } = segmentStyle(seg, isPast);
            // Keyed by place + mode: a mode switch redraws, a time change glides.
            return <Arc key={`${mode}-${i}`} from={s1} to={s2} mode={mode} stroke={stroke} opacity={opacity} />;
          })}

          {showWindow &&
            [startAngle, endAngle].map((a, idx) => {
              const p1 = polar(a, R - 11);
              const p2 = polar(a, R + 15);
              return (
                <line
                  key={idx}
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke="var(--foreground)"
                  strokeOpacity={0.8}
                  strokeWidth={2}
                  strokeLinecap="round"
                />
              );
            })}

          {nowAngle !== null &&
            (() => {
              const inner = polar(nowAngle, R - 26);
              const outer = polar(nowAngle, R + 18);
              return (
                <>
                  <line
                    x1={inner.x}
                    y1={inner.y}
                    x2={outer.x}
                    y2={outer.y}
                    stroke="var(--foreground)"
                    strokeWidth={2.5}
                    strokeLinecap="round"
                  />
                  <circle cx={inner.x} cy={inner.y} r={3.5} fill="var(--foreground)" />
                </>
              );
            })()}
        </svg>

        <div aria-hidden="true">
          {hourLabels.map(({ angle, text }) => {
            const pos = place(angle, R + 24);
            return (
              <span
                key={text}
                className="tabular pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 text-xs text-subtle-foreground"
                style={{ left: pos.left, top: pos.top }}
              >
                {text}
              </span>
            );
          })}

          {showWindow && available !== null && (
            <>
              <Stamp
                angle={startAngle}
                time={formatClock(start, mode)}
                caption={sameSpot ? `start · end ${formatClock(windowEnd, mode)}` : "start"}
              />
              {!sameSpot && (
                <Stamp
                  angle={endAngle}
                  time={formatClock(windowEnd, mode)}
                  caption={`end · ${formatDuration(available)}`}
                />
              )}
            </>
          )}

          {pill && effectiveNow !== null && (
            <span
              className="tabular pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground px-2 py-0.5 text-xs font-medium whitespace-nowrap text-background"
              style={{ left: pill.left, top: pill.top }}
            >
              {formatClock(effectiveNow, mode)}
            </span>
          )}

          <div className="pointer-events-none absolute top-1/2 left-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-0.5">
            <RollingText value={centerValue} className="tabular text-[26px] leading-none font-medium text-foreground" />
            <span className="text-xs text-muted-foreground">{centerLabel}</span>
          </div>
        </div>
      </div>

      <ul className="mt-1 flex flex-wrap justify-center gap-x-3.5 gap-y-1" aria-label="Legend">
        <LegendItem color="var(--success)" label="Done" />
        <LegendItem color="var(--brand)" label="In progress" />
        <LegendItem color="color-mix(in oklch, var(--muted-foreground) 45%, transparent)" label="Planned" />
        {hasOver && <LegendItem color="var(--warning)" label="Past your window" />}
      </ul>
    </div>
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
