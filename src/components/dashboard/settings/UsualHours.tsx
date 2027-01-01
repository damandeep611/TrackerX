"use client";

import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Input } from "@/components/ui/input";
import { RollingText } from "@/components/ui/metric";
import { formatClock, type DialMode } from "@/lib/day-clock";
import { formatDuration } from "@/lib/duration";
import { HOURS_STEP, moveWindow, windowPieces, type HoursWindow, type WindowPart } from "@/lib/usual-hours";
import { cn } from "@/lib/utils";
import { MAX_AVAILABLE_MINUTES } from "@/types/tracker";

const KEYS: Record<string, number> = { ArrowLeft: -HOURS_STEP, ArrowDown: -HOURS_STEP, ArrowRight: HOURS_STEP, ArrowUp: HOURS_STEP };
const pct = (share: number) => `${share * 100}%`;
const hourLabel = (h: number, clock: DialMode) =>
  clock === "24h" ? `${String(h).padStart(2, "0")}:00` : h % 24 === 0 ? "midnight" : h === 12 ? "noon" : `${h % 12} ${h < 12 ? "am" : "pm"}`;

/**
 * The usual hours on a midnight-to-midnight bar: drag an end, or the middle to move both.
 * The time fields under it take exact times and nights.
 */
export function UsualHours({
  value,
  draft,
  clock,
  onDraft,
  onSave,
}: {
  value: HoursWindow;
  /** The window while it's being dragged. */
  draft: HoursWindow | null;
  clock: DialMode;
  onDraft: (w: HoursWindow | null) => void;
  onSave: (w: HoursWindow) => void;
}) {
  const bar = useRef<HTMLDivElement>(null);
  const grab = useRef<{ x: number; part: WindowPart; from: HoursWindow } | null>(null);
  const shown = draft ?? value;
  const end = shown.from + shown.minutes;
  const pieces = windowPieces(shown);
  const main = pieces.length > 1 && pieces[1].width > pieces[0].width ? 1 : 0;

  const save = (w: HoursWindow) => {
    if (w.from !== value.from || w.minutes !== value.minutes) onSave(w);
  };
  const handlers = (part: WindowPart) => ({
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (e.button !== 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      grab.current = { x: e.clientX, part, from: shown };
    },
    onPointerMove: (e: PointerEvent) => {
      const g = grab.current;
      const width = bar.current?.clientWidth;
      if (!g || !width) return;
      onDraft(moveWindow(g.from, g.part, Math.round((((e.clientX - g.x) / width) * 1440) / HOURS_STEP) * HOURS_STEP));
    },
    onPointerUp: () => {
      if (grab.current && draft) save(draft);
      grab.current = null;
      onDraft(null);
    },
    onPointerCancel: () => {
      grab.current = null;
      onDraft(null);
    },
  });
  const onKey = (part: WindowPart) => (e: KeyboardEvent) => {
    const by = KEYS[e.key];
    if (!by) return;
    e.preventDefault();
    save(moveWindow(value, part, by, true));
  };
  const handle = (part: "start" | "end", label: string, at: number) => (
    <span
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={1440}
      aria-valuenow={at > 1440 ? at - 1440 : at}
      aria-valuetext={formatClock(at, clock)}
      onKeyDown={onKey(part)}
      {...handlers(part)}
      // Inside the band at both ends, so it can be grabbed at midnight too.
      className={cn(
        "group/end absolute inset-y-0 z-10 grid w-6 cursor-ew-resize touch-none place-items-center rounded-xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring",
        part === "end" && "-translate-x-full"
      )}
      style={{ left: pct((at > 1440 ? at - 1440 : at) / 1440) }}
    >
      <span className="h-6 w-1 rounded-full bg-brand-fill transition-[height] duration-200 group-hover/end:h-9 group-focus-visible/end:h-9" />
    </span>
  );

  return (
    <div className="pt-4">
      <div ref={bar} className="relative h-14 rounded-xl bg-surface-2">
        {pieces.map((p, i) => (
          <div
            key={i}
            {...handlers("all")}
            className={cn(
              "absolute inset-y-0 grid cursor-grab touch-none place-items-center overflow-hidden bg-brand-fill/25 text-sm font-medium text-foreground select-none active:cursor-grabbing",
              pieces.length === 1 ? "rounded-xl" : i === 0 ? "rounded-l-xl" : "rounded-r-xl"
            )}
            style={{ left: pct(p.left), width: pct(p.width) }}
          >
            {i === main && p.width > 0.14 && <RollingText value={formatDuration(shown.minutes)} className="tabular" />}
          </div>
        ))}
        {handle("start", "Day starts", shown.from)}
        {handle("end", "Day ends", end)}
      </div>
      <div className="tabular relative mt-1.5 h-4 text-[11px] text-subtle-foreground" aria-hidden>
        {[0, 6, 12, 18, 24].map((h) => (
          <span key={h} className={cn("absolute", h === 24 ? "right-0" : h > 0 && "-translate-x-1/2")} style={h === 24 ? undefined : { left: pct(h / 24) }}>
            {hourLabel(h, clock)}
          </span>
        ))}
      </div>
      {/* Remounts when the hours change, so the fields follow the bar. */}
      <HoursFields key={`${shown.from}-${shown.minutes}`} value={shown} onSave={save} />
    </div>
  );
}

const toMinutes = (value: string) => {
  const m = /^(\d{2}):(\d{2})/.exec(value);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

/** From / to, saved when both fields are left with a valid pair. An end before the start means the next morning. */
function HoursFields({ value, onSave }: { value: HoursWindow; onSave: (w: HoursWindow) => void }) {
  const [start, setStart] = useState(() => formatClock(value.from));
  const [end, setEnd] = useState(() => formatClock(value.from + value.minutes));
  const a = toMinutes(start);
  const b = toMinutes(end);
  const length = a === null || b === null ? null : (b - a + 1440) % 1440;
  const error =
    length === null
      ? "Enter both times."
      : length === 0
        ? "Start and end can't be the same."
        : length > MAX_AVAILABLE_MINUTES
          ? `That's ${formatDuration(length)}. A day can be up to ${formatDuration(MAX_AVAILABLE_MINUTES)}.`
          : null;
  const field = (label: string, text: string, set: (v: string) => void) => (
    <Input
      type="time"
      step={300}
      value={text}
      aria-label={label}
      onChange={(e) => set(e.target.value)}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      aria-invalid={!!error || undefined}
      aria-describedby="usual-hours-note"
      className="tabular h-8 w-[7.5rem]"
    />
  );
  return (
    <div
      className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-2 text-[13px] text-muted-foreground"
      onBlur={(e) => {
        // Moving from one field to the other isn't done yet.
        if (!e.currentTarget.contains(e.relatedTarget) && !error && a !== null && length !== null) onSave({ from: a, minutes: length });
      }}
    >
      {field("Day starts at", start, setStart)}
      to
      {field("Day ends at", end, setEnd)}
      <p id="usual-hours-note" aria-live="polite" className={error ? "text-danger" : undefined}>
        {error ?? (a !== null && b !== null && b < a ? "Ends the next morning." : "")}
      </p>
    </div>
  );
}
