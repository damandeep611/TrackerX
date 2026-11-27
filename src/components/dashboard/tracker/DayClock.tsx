"use client";

import { DIAL_SPAN, minuteToAngle, type ClockSegment, type DialMode } from "@/lib/day-clock";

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

const CX = 140;
const CY = 140;
const R = 94;
const STROKE = 16;

function polar(angleDeg: number, radius: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: CX + radius * Math.cos(rad),
    y: CY + radius * Math.sin(rad),
  };
}

function arcPath(m1: number, m2: number, mode: DialMode, radius = R): string {
  const span = DIAL_SPAN[mode];
  const clamped = Math.min(Math.max(m2 - m1, 0), span - 0.1);
  const a1 = minuteToAngle(m1, mode);
  const sweep = (clamped / span) * 360;
  const a2 = a1 + sweep;
  const p1 = polar(a1, radius);
  const p2 = polar(a2, radius);
  const largeArc = sweep > 180 ? 1 : 0;
  return `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A ${radius} ${radius} 0 ${largeArc} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
}

const LABELS_24H = [
  { angle: 0, text: "00" },
  { angle: 90, text: "06" },
  { angle: 180, text: "12" },
  { angle: 270, text: "18" },
];

const LABELS_12H = [
  { angle: 0, text: "12" },
  { angle: 90, text: "3" },
  { angle: 180, text: "6" },
  { angle: 270, text: "9" },
];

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

  const tickCount = mode === "24h" ? 24 : 12;
  const majorMod = mode === "24h" ? 6 : 3;
  const labels = mode === "24h" ? LABELS_24H : LABELS_12H;

  return (
    <svg
      viewBox="0 0 280 280"
      className="w-full max-w-[280px]"
      role="img"
      aria-label={ariaLabel}
    >
      <g aria-hidden="true">
        {/* 1. Track */}
        <circle cx={CX} cy={CY} r={R} stroke="var(--surface-3)" strokeWidth={STROKE} fill="none" />

        {/* 2. Window */}
        {showWindow && (
          <>
            <path
              d={arcPath(start, windowEnd, mode)}
              stroke="color-mix(in oklch, var(--brand) 7%, transparent)"
              strokeWidth={30}
              strokeLinecap="round"
              fill="none"
            />
            <path
              d={arcPath(start, windowEnd, mode)}
              stroke="color-mix(in oklch, var(--brand) 16%, transparent)"
              strokeWidth={STROKE}
              fill="none"
            />
          </>
        )}

        {/* 3. Segments */}
        {segments.map((seg, i) => {
          const s1 = seg.from + 3;
          const s2 = seg.to - 3;
          if (s2 - s1 < 7) return null;

          let stroke = "var(--brand)";
          let strokeOpacity = 1;
          if (isPast && seg.kind === "planned") {
            stroke = "var(--border-strong)";
            strokeOpacity = 1;
          } else if (seg.kind === "logged" && !seg.over) {
            stroke = "var(--brand)";
            strokeOpacity = 1;
          } else if (seg.kind === "planned" && !seg.over) {
            stroke = "var(--brand)";
            strokeOpacity = 0.3;
          } else if (seg.kind === "logged" && seg.over) {
            stroke = "var(--warning)";
            strokeOpacity = 1;
          } else {
            stroke = "var(--warning)";
            strokeOpacity = 0.45;
          }

          return (
            <path
              key={i}
              d={arcPath(s1, s2, mode)}
              stroke={stroke}
              strokeOpacity={strokeOpacity}
              strokeWidth={STROKE}
              strokeLinecap="round"
              fill="none"
            />
          );
        })}

        {/* 4. Window edges */}
        {showWindow &&
          [start, windowEnd].map((m, idx) => {
            const a = minuteToAngle(m, mode);
            const p1 = polar(a, R - 11);
            const p2 = polar(a, R + 11);
            return (
              <line
                key={idx}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke="var(--brand)"
                strokeWidth={2}
              />
            );
          })}

        {/* 5. Hour ticks */}
        {Array.from({ length: tickCount }, (_, i) => {
          const major = i % majorMod === 0;
          const a = (i / tickCount) * 360;
          const p1 = polar(a, R + 13);
          const p2 = polar(a, major ? R + 19 : R + 16);
          return (
            <line
              key={i}
              x1={p1.x}
              y1={p1.y}
              x2={p2.x}
              y2={p2.y}
              stroke={major ? "var(--subtle-foreground)" : "var(--border-strong)"}
              strokeWidth={major ? 2 : 1.5}
            />
          );
        })}

        {/* 6. Labels */}
        {labels.map(({ angle, text }) => {
          const p = polar(angle, R + 32);
          return (
            <text
              key={text}
              x={p.x}
              y={p.y}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={11}
              fill="var(--muted-foreground)"
              className="font-mono"
            >
              {text}
            </text>
          );
        })}

        {/* 7. Now hand */}
        {effectiveNow !== null && (
          <>
            {(() => {
              const a = minuteToAngle(effectiveNow, mode);
              const inner = polar(a, R - 24);
              const outer = polar(a, R + 14);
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
          </>
        )}

        {/* 8. Center text */}
        <text
          x={CX}
          y={CY - 4}
          textAnchor="middle"
          fontSize={28}
          fill="var(--foreground)"
          className="font-mono font-medium"
        >
          {centerValue}
        </text>
        <text
          x={CX}
          y={CY + 18}
          textAnchor="middle"
          fontSize={12}
          fill="var(--muted-foreground)"
        >
          {centerLabel}
        </text>
      </g>
    </svg>
  );
}
