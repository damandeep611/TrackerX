"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, Triangle } from "lucide-react";

import { MetricValue } from "@/components/ui/metric";
import { useDrawIn } from "@/hooks/useDrawIn";
import { cn } from "@/lib/utils";

export type KpiDelta = {
  text?: string;
  direction: "up" | "down";
  tone: "good" | "bad" | "neutral";
};

export type KpiTileProps = {
  title: string;
  href: string;
  value: number | string;
  unit?: string;
  decimals?: number;
  delta?: KpiDelta;
  caption?: React.ReactNode;
  /** 7 values, oldest -> newest. */
  bars: number[];
  /** One per bar, shown in place of the caption while it's pointed at ("" = nothing to say). */
  barLabels?: string[];
  /** CSS color token, e.g. "var(--chart-2)". */
  color: string;
};

const TONE_CLASS: Record<KpiDelta["tone"], string> = {
  good: "text-success",
  bad: "text-warning",
  neutral: "text-muted-foreground",
};

/** KPI tile: metric, optional delta, 7-day pill bars, and a caption that wraps under them. */
export function KpiTile({
  title,
  href,
  value,
  unit,
  decimals,
  delta,
  caption,
  bars,
  barLabels,
  color,
}: KpiTileProps) {
  const max = Math.max(...bars, 1);
  const [drawRef, play, delay] = useDrawIn<HTMLDivElement>();
  const [pointed, setPointed] = React.useState<number | null>(null);
  const pointedLabel = pointed === null ? "" : (barLabels?.[pointed] ?? "");

  return (
    <article className="group/kpi flex min-w-0 flex-col gap-2 rounded-2xl border border-border bg-card p-4 shadow-panel">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-medium text-foreground">{title}</h3>
        <Link
          href={href}
          aria-label={`Open ${title} in History`}
          className="grid size-7 shrink-0 place-items-center rounded-full border border-border bg-surface-2 text-muted-foreground transition-colors hover:border-border-strong hover:text-foreground"
        >
          <ArrowUpRight
            className="size-3.5 transition-transform duration-200 group-hover/kpi:translate-x-px group-hover/kpi:-translate-y-px"
            aria-hidden
          />
        </Link>
      </div>

      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <div className="flex items-center gap-1.5">
            <MetricValue value={value} unit={unit} decimals={decimals} />
            {delta && (
              <Triangle
                className={cn(
                  "size-2.5 shrink-0",
                  TONE_CLASS[delta.tone],
                  delta.direction === "down" && "rotate-180"
                )}
                fill="currentColor"
                aria-hidden
              />
            )}
          </div>
          {delta?.text && (
            <p className={cn("tabular text-xs font-medium", TONE_CLASS[delta.tone])}>
              {delta.text}
            </p>
          )}
        </div>

        <div
          ref={drawRef}
          role="img"
          aria-label={`${title}, last 7 days`}
          className="-mr-0.5 flex h-12 shrink-0 items-end"
          style={play}
          onPointerLeave={() => setPointed(null)}
        >
          {bars.map((v, i) => {
            const isLast = i === bars.length - 1;
            const heightPct = Math.round(20 + (Math.max(0, v) / max) * 80);
            return (
              // The column is the target, so there are no gaps between thin bars.
              <span
                key={i}
                className="flex h-full items-end px-0.5"
                onPointerEnter={(e) => e.pointerType !== "touch" && setPointed(i)}
              >
                <span
                  className={cn(
                    "bar-in w-1.5 rounded-full transition-colors duration-150",
                    pointed === i && pointedLabel ? "bg-foreground" : isLast ? "tone-bar" : "bg-surface-3"
                  )}
                  style={{ height: `${heightPct}%`, "--tone": color, ...delay(0.1 + i * 0.045) } as React.CSSProperties}
                />
              </span>
            );
          })}
        </div>
      </div>

      {caption && (
        // Both share one cell, so the tile keeps its height.
        <div className="grid text-xs leading-snug *:[grid-area:1/1]">
          <p className={cn("text-subtle-foreground", pointedLabel && "invisible")}>{caption}</p>
          {pointedLabel && (
            <p aria-hidden className="tabular truncate text-foreground">
              {pointedLabel}
            </p>
          )}
        </div>
      )}
    </article>
  );
}

/** A row of KpiTiles straight on the page, under one small heading line with a History link. */
export function KpiPanel({
  title,
  subtitle,
  historyHref,
  children,
}: {
  title: string;
  subtitle?: string;
  historyHref: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-label={title} className="space-y-2.5">
      <div className="flex items-baseline justify-between gap-3 px-1">
        <h2 className="text-sm font-medium text-foreground">
          {title}
          {subtitle && <span className="font-normal text-muted-foreground"> {subtitle}</span>}
        </h2>
        <Link
          href={historyHref}
          className="shrink-0 text-xs text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
        >
          History ›
        </Link>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">{children}</div>
    </section>
  );
}
