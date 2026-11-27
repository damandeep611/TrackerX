import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, Triangle } from "lucide-react";

import { Card, CardAction, CardHeader, CardTitle } from "@/components/ui/card";
import { MetricValue } from "@/components/ui/metric";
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
  /** CSS color token, e.g. "var(--chart-2)". */
  color: string;
};

const TONE_CLASS: Record<KpiDelta["tone"], string> = {
  good: "text-success",
  bad: "text-warning",
  neutral: "text-muted-foreground",
};

/** Compact KPI tile with metric, optional delta, caption, and 7-day pill bars. */
export function KpiTile({
  title,
  href,
  value,
  unit,
  decimals,
  delta,
  caption,
  bars,
  color,
}: KpiTileProps) {
  const max = Math.max(...bars, 1);

  return (
    <article className="flex min-w-0 flex-col gap-2.5 rounded-xl border border-border bg-surface-2 p-3.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-medium text-foreground">{title}</h3>
        <Link
          href={href}
          aria-label={`Open ${title} in History`}
          className="grid size-7 shrink-0 place-items-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:border-border-strong hover:text-foreground"
        >
          <ArrowUpRight className="size-3.5" aria-hidden />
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
          {caption && (
            <p className="truncate text-xs text-subtle-foreground">{caption}</p>
          )}
        </div>

        <div
          role="img"
          aria-label={`${title}, last 7 days`}
          className="flex h-14 shrink-0 items-center gap-1"
        >
          {bars.map((v, i) => {
            const isLast = i === bars.length - 1;
            const heightPct = Math.round(35 + (Math.max(0, v) / max) * 65);
            return (
              <span
                key={i}
                className={cn("w-1.5 rounded-full", !isLast && "bg-surface-3")}
                style={{
                  height: `${heightPct}%`,
                  background: isLast ? color : undefined,
                }}
              />
            );
          })}
        </div>
      </div>
    </article>
  );
}

/** Outer card wrapping a 4-column grid of KpiTiles with a History link. */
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
    <Card>
      <CardHeader>
        <CardTitle className="flex-wrap gap-x-1.5 gap-y-0">
          <span>{title}</span>
          {subtitle && (
            <span className="font-normal text-muted-foreground">{subtitle}</span>
          )}
        </CardTitle>
        <CardAction>
          <Link
            href={historyHref}
            className="text-xs text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
          >
            History ›
          </Link>
        </CardAction>
      </CardHeader>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {children}
      </div>
    </Card>
  );
}
