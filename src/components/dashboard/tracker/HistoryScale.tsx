"use client";

import { useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatClock, type DialMode } from "@/lib/day-clock";
import type { HistoryAxis, UsualHours } from "@/lib/history";
import { duration, ease } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { hourLabel, pos, ROW_GRID } from "./history-grid";

/** Scrolled this far (px), "Back to top" shows. */
const FAR = 400;

/** The dashboard's <main> is what scrolls, not the window. */
const scrollerOf = (el: HTMLElement) => el.closest("main") ?? document.documentElement;

/**
 * The usual hours over the scale every row is drawn against, stuck to the top while the
 * days scroll under it. A line follows the pointer over the rows, its time on the scale.
 */
export function HistoryScale({
  usual,
  axis,
  mode,
  color,
  rows,
}: {
  usual: UsualHours;
  axis: HistoryAxis;
  mode: DialMode;
  /** The filtered skill's colour; the app color when null. */
  color: string | null;
  /** The list the pointer is followed over. */
  rows: RefObject<HTMLElement | null>;
}) {
  const scale = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLSpanElement>(null);
  const pill = useRef<HTMLSpanElement>(null);

  // On every move, so it's written straight to the DOM.
  useEffect(() => {
    const list = rows.current;
    if (!list) return;
    const hide = () => {
      if (line.current) line.current.style.opacity = "0";
      if (pill.current) pill.current.style.opacity = "0";
    };
    const move = (e: PointerEvent) => {
      if (!scale.current || !line.current || !pill.current || e.pointerType === "touch") return;
      const s = scale.current.getBoundingClientRect();
      const x = e.clientX - s.left;
      if (x < 0 || x > s.width || (e.target as HTMLElement).closest("[data-day-detail]")) return hide();
      const minute = Math.round((axis.from + (x / s.width) * (axis.to - axis.from)) / 5) * 5;
      pill.current.textContent = formatClock(minute, mode);
      const half = pill.current.offsetWidth / 2;
      pill.current.style.left = `${Math.min(Math.max(x, half), s.width - half)}px`;
      pill.current.style.opacity = "1";
      line.current.style.left = `${x}px`;
      line.current.style.height = `${Math.max(0, Math.min(list.getBoundingClientRect().bottom, window.innerHeight) - s.bottom)}px`;
      line.current.style.opacity = "0.4";
    };
    list.addEventListener("pointermove", move);
    list.addEventListener("pointerleave", hide);
    return () => {
      list.removeEventListener("pointermove", move);
      list.removeEventListener("pointerleave", hide);
    };
  }, [axis, mode, rows]);

  return (
    <div className={cn(ROW_GRID, "sticky top-0 z-10 items-end border-b border-border bg-background pt-2.5 pb-1.5")}>
      <p className="pb-[1.375rem] text-[13px] font-semibold text-foreground">Usual</p>
      <div aria-hidden>
        <div className="flex h-8 items-end gap-px" style={color ? ({ "--tone": color } as CSSProperties) : undefined}>
          {usual.bins.map((v, i) => (
            <span
              key={i}
              className="tone-bar flex-1 rounded-t-[2px] transition-[height,background-color] duration-500 ease-[var(--ease-out-soft)]"
              style={{ height: v > 0 ? `max(${v * 100}%, 2px)` : 0 }}
            />
          ))}
        </div>
        <div ref={scale} className="tabular relative mt-1 h-[17px] text-[11px] text-subtle-foreground">
          {axis.ticks.map((t, i) => (
            <span
              key={t}
              className={cn("absolute whitespace-nowrap", i % 2 === 1 && "max-sm:hidden")}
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
          <span ref={line} className="pointer-events-none absolute top-full w-px bg-foreground opacity-0 transition-opacity duration-150" />
        </div>
      </div>
      <span />
    </div>
  );
}

/** A pill that floats over the list once scrolled down. */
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
