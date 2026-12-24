"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatClock, type DialMode } from "@/lib/day-clock";
import { formatDuration } from "@/lib/duration";
import { duration, ease } from "@/lib/motion";
import { formatMaybe, formatShortDate } from "@/lib/tracker";
import { cn } from "@/lib/utils";
import { BAR_CELL, END_CELL, hourLabel, pos, ROW_GRID, segmentColor, span, type Axis, type DayLine, type UsualDay } from "./history-grid";

/** Scrolled this far (px), "Back to top" shows. */
const FAR = 400;
/** A day within this many minutes of the average reads "about usual". */
const ABOUT = 10;

/** The dashboard's <main> is what scrolls, not the window. */
const scrollerOf = (el: HTMLElement) => el.closest("main") ?? document.documentElement;

/**
 * "A usual day" and the hours, stuck to the top of the History card while the
 * days scroll under it. The lane under the hours repeats one day right against
 * the scale: the day the pointer is on, else the first one below the strip.
 *
 * The outer box keeps its height and only the panel inside shrinks, so the
 * page never jumps when it sticks. Must sit directly in the History card, whose
 * days are `<li data-day="YYYY-MM-DD">`.
 */
export function HistoryStrip({
  lines,
  usual,
  axis,
  mode,
  today,
}: {
  lines: Map<string, DayLine>;
  usual: UsualDay | null;
  axis: Axis;
  mode: DialMode;
  today: string;
}) {
  const [stuck, setStuck] = useState(false);
  const [date, setDate] = useState(today);
  const root = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const scale = useRef<HTMLDivElement>(null);
  const guide = useRef<HTMLDivElement>(null);
  const pill = useRef<HTMLSpanElement>(null);

  // Where the strip and the pointer are. The hour line and the row highlight
  // follow the pointer on every frame, so they are written straight to the DOM.
  useEffect(() => {
    const card = root.current?.parentElement;
    if (!root.current || !card) return;
    const scroller = scrollerOf(card);
    let pointer: { x: number; y: number } | null = null;
    let frame = 0;
    let marked: HTMLElement | null = null;

    const placeGuide = (under: Element | null) => {
      if (!scale.current || !guide.current || !pill.current) return;
      const s = scale.current.getBoundingClientRect();
      const c = card.getBoundingClientRect();
      const on =
        pointer !== null &&
        under !== null &&
        card.contains(under) &&
        !under.closest("[data-day-detail]") &&
        pointer.x >= s.left &&
        pointer.x <= s.right;
      guide.current.style.opacity = on ? "0.5" : "0";
      pill.current.style.opacity = on ? "1" : "0";
      if (!on || !pointer) return;
      const x = pointer.x - s.left;
      const minute = Math.round((axis.from + (x / s.width) * (axis.to - axis.from)) / 5) * 5;
      pill.current.textContent = formatClock(minute, mode);
      const half = pill.current.offsetWidth / 2;
      pill.current.style.left = `${Math.min(Math.max(x, half), s.width - half)}px`;
      guide.current.style.left = `${pointer.x - c.left - card.clientLeft}px`;
      guide.current.style.top = `${s.bottom - c.top}px`;
      guide.current.style.height = `${Math.max(c.bottom - s.bottom - 2, 0)}px`;
    };

    const update = () => {
      frame = 0;
      const isStuck = card.getBoundingClientRect().top < scroller.getBoundingClientRect().top - 1;
      const under = pointer ? document.elementFromPoint(pointer.x, pointer.y) : null;
      let row = under?.closest<HTMLElement>("[data-day]") ?? null;
      let reading: HTMLElement | null = null;
      if (!pointer && panel.current) {
        const edge = panel.current.getBoundingClientRect().bottom - 4;
        reading = [...card.querySelectorAll<HTMLElement>("[data-day]")].find((r) => r.getBoundingClientRect().top >= edge) ?? null;
        row = reading;
      }
      const mark = isStuck ? reading : null;
      if (mark !== marked) {
        marked?.removeAttribute("data-reading");
        mark?.setAttribute("data-reading", "");
        marked = mark;
      }
      setStuck(isStuck);
      if (row?.dataset.day) setDate(row.dataset.day);
      placeGuide(under);
    };
    const soon = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      pointer = { x: e.clientX, y: e.clientY };
      soon();
    };
    const onLeave = () => {
      pointer = null;
      soon();
    };

    soon();
    scroller.addEventListener("scroll", soon, { passive: true });
    window.addEventListener("resize", soon);
    card.addEventListener("pointermove", onMove);
    card.addEventListener("pointerleave", onLeave);
    return () => {
      cancelAnimationFrame(frame);
      marked?.removeAttribute("data-reading");
      scroller.removeEventListener("scroll", soon);
      window.removeEventListener("resize", soon);
      card.removeEventListener("pointermove", onMove);
      card.removeEventListener("pointerleave", onLeave);
    };
  }, [axis, mode]);

  const line = lines.get(date);
  const day = line?.day && line.day.total > 0 ? line.day : null;
  const label = date === today ? "Today" : formatShortDate(date);

  return (
    <>
      <div
        ref={root}
        className={cn(
          "pointer-events-none sticky top-0 z-10 -mx-1.5 -mt-1.5",
          usual ? "h-[8.125rem] sm:h-[6.25rem]" : "h-[5.625rem] sm:h-[3.75rem]"
        )}
      >
        <div
          ref={panel}
          className={cn(
            ROW_GRID,
            "pointer-events-auto content-start overflow-clip border-b bg-card px-5 transition-[height,padding,border-color,box-shadow] duration-300 ease-[var(--ease-out-soft)] max-sm:gap-y-1.5",
            stuck
              ? cn("border-border-strong pt-2 shadow-raised", usual ? "h-[6.5rem] sm:h-[4.75rem]" : "h-20 sm:h-[3.25rem]")
              : "h-full rounded-t-2xl border-transparent pt-3"
          )}
        >
          <div className="flex flex-col justify-between self-stretch text-[13px] leading-[1.35] font-medium whitespace-nowrap text-foreground">
            {usual && <span className="hidden sm:block">A usual day</span>}
            <Swap id={date} className="sm:mt-auto">
              {label}
            </Swap>
          </div>

          <div className={cn(BAR_CELL, "relative")} aria-hidden>
            {usual && (
              <div
                className={cn(
                  "flex items-end gap-px transition-[height] duration-300 ease-[var(--ease-out-soft)]",
                  stuck ? "h-6" : "h-9"
                )}
              >
                {usual.bins.map((v, i) => (
                  <div
                    key={i}
                    className="tone-bar min-h-px flex-1 rounded-t-[2px]"
                    style={{ height: `${Math.max(v * 100, 4)}%`, opacity: 0.3 + v * 0.7 }}
                  />
                ))}
              </div>
            )}
            <div
              ref={scale}
              className={cn(
                "tabular relative mt-1 h-[17px] text-[11px] transition-colors",
                stuck ? "text-muted-foreground" : "text-subtle-foreground"
              )}
            >
              {axis.ticks.map((t, i) => (
                <span
                  key={t}
                  className={cn("absolute whitespace-nowrap", axis.ticks.length > 6 && i % 2 === 1 && "max-sm:hidden")}
                  style={{
                    left: `${pos(t, axis)}%`,
                    transform: t === axis.from ? undefined : t === axis.to ? "translateX(-100%)" : "translateX(-50%)",
                  }}
                >
                  {hourLabel(t, mode)}
                </span>
              ))}
              <span
                ref={pill}
                className="absolute top-0 -translate-x-1/2 rounded-full bg-foreground px-1.5 leading-[17px] font-medium whitespace-nowrap text-background opacity-0 transition-opacity duration-150"
              />
            </div>
            <div className="relative mt-[3px] h-2.5 overflow-hidden rounded-[3px] bg-surface-2">
              {line?.segments.map((s, i) => (
                <span
                  key={i}
                  className={cn(
                    "absolute inset-y-px min-w-[2px] rounded-[2px] transition-[left,width] duration-200 ease-[var(--ease-out-soft)]",
                    segmentColor(s)
                  )}
                  style={{ left: `${pos(s.from, axis)}%`, width: `${span(s.from, s.to, axis)}%` }}
                />
              ))}
            </div>
          </div>

          <div
            className={cn(
              END_CELL,
              "flex items-baseline justify-end gap-2 self-stretch text-right text-xs whitespace-nowrap text-muted-foreground sm:flex-col sm:items-end sm:justify-between sm:gap-0"
            )}
          >
            <span>{day ? comparison(day.actualMinutes, usual?.minutes ?? null, date === today) : ""}</span>
            <Swap id={date} className={cn(day ? "tabular text-[13px] text-foreground" : "text-[13px]")}>
              {day ? formatMaybe(day.actualMinutes, "0m") : date === today ? "nothing yet" : "off"}
            </Swap>
          </div>
        </div>
      </div>
      <div ref={guide} aria-hidden className="pointer-events-none absolute z-10 w-px bg-foreground opacity-0 transition-opacity duration-150" />
    </>
  );
}

/** Text that slides up a little when it changes to another day's. */
function Swap({ id, className, children }: { id: string; className?: string; children: React.ReactNode }) {
  // The first day is simply there; only changes move.
  const [first] = useState(id);
  return (
    <motion.span
      key={id}
      className={cn("block", className)}
      initial={id === first ? false : { opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: duration.fast, ease: ease.out }}
    >
      {children}
    </motion.span>
  );
}

function comparison(minutes: number, usual: number | null, isToday: boolean): string {
  if (isToday) return "so far";
  if (usual === null) return "";
  const diff = Math.round((minutes - usual) / 5) * 5;
  if (Math.abs(diff) < ABOUT) return "about usual";
  return `${formatDuration(Math.abs(diff))} ${diff > 0 ? "over" : "under"} usual`;
}

/** A pill that floats over the list once scrolled down; at the end of the page it rests under "Show older weeks". */
export function BackToTop() {
  const [shown, setShown] = useState(false);
  const reduce = useReducedMotion();
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!root.current) return;
    const scroller = scrollerOf(root.current);
    const onScroll = () => setShown(scroller.scrollTop > FAR);
    onScroll();
    scroller.addEventListener("scroll", onScroll, { passive: true });
    return () => scroller.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div ref={root} className="pointer-events-none sticky bottom-5 z-20 flex h-8 items-end justify-center">
      <AnimatePresence>
        {shown && (
          <motion.div
            className="pointer-events-auto"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: duration.base, ease: ease.out }}
          >
            <Button
              variant="outline"
              size="sm"
              className="rounded-full bg-popover shadow-raised"
              onClick={() => root.current && scrollerOf(root.current).scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" })}
            >
              <ArrowUp /> Back to top
            </Button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
