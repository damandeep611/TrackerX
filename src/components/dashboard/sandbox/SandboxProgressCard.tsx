"use client";

import { useState } from "react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, Well } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { MetricValue } from "@/components/ui/metric";
import { useSetMilestone } from "@/hooks/useSandbox";
import { etaAtPace, formatDay, formatHours, weeklyPace, type SkillInsights } from "@/lib/insights";
import type { Marker } from "@/lib/milestones";
import { cn } from "@/lib/utils";

type SandboxProgressCardProps = {
  sandboxId: string;
  targetHours: number;
  insights: SkillInsights;
  markers: Marker[];
  sessionCount: number;
  monthMinutes: number;
  monthLabel: string;
};

const round1 = (n: number) => Math.round(n * 10) / 10;

export function SandboxProgressCard({
  sandboxId,
  targetHours,
  insights,
  markers,
  sessionCount,
  monthMinutes,
  monthLabel,
}: SandboxProgressCardProps) {
  const [editing, setEditing] = useState<Marker | null>(null);

  const totalMinutes = insights.totalMinutes;
  const totalHoursRounded = round1(totalMinutes / 60);
  const streakDays = insights.streak.current;

  const nextMarker = markers.find((m) => m.next);
  const targetReached = totalMinutes >= targetHours * 60 || !nextMarker;
  const remaining = nextMarker ? Math.max(0, nextMarker.hourMark * 60 - totalMinutes) : 0;
  const etaDate = nextMarker ? etaAtPace(insights.today, remaining, weeklyPace(insights)) : null;
  const when = etaDate ? formatDay(etaDate, insights.today) : null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Progress</CardTitle>
      </CardHeader>

      <Well className="p-4 sm:p-5">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3.5">
            <MetricValue
              value={totalHoursRounded}
              decimals={1}
              unit="h"
              size="xl"
              className="[&>span:first-child]:text-4xl sm:[&>span:first-child]:text-5xl"
            />
            <div className="flex flex-col items-start gap-0.5">
              <span className="tabular rounded-full bg-success-soft px-2 py-0.5 text-[11px] font-medium text-success">
                ↑ {formatHours(monthMinutes)}
              </span>
              <span className="text-xs text-muted-foreground">logged in {monthLabel}</span>
            </div>
          </div>

          <dl className="flex gap-7">
            <div>
              <dt className="text-xs text-muted-foreground">This week</dt>
              <dd className="tabular mt-0.5 text-base text-foreground">
                {formatHours(insights.last7.minutes)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Streak</dt>
              <dd className="tabular mt-0.5 text-base text-foreground">
                {streakDays} {streakDays === 1 ? "day" : "days"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Sessions</dt>
              <dd className="tabular mt-0.5 text-base text-foreground">{sessionCount}</dd>
            </div>
          </dl>
        </div>

        <ProgressTrack
          targetHours={targetHours}
          totalMinutes={totalMinutes}
          markers={markers}
          onSelectMarker={setEditing}
        />

        <div className="mt-3.5 rounded-full border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
          {targetReached ? (
            <>Target reached · {formatHours(totalMinutes)} logged</>
          ) : (
            <>
              Next:{" "}
              <span className="text-foreground">
                {nextMarker.label ?? `${nextMarker.hourMark}h marker`}
              </span>{" "}
              at {nextMarker.hourMark}h ·{" "}
              <span className="tabular text-foreground">{formatHours(remaining)}</span> to go
              {when ? `, about ${when} at your pace` : ""}
            </>
          )}
        </div>
      </Well>

      {editing && (
        <RenameMilestoneDialog
          sandboxId={sandboxId}
          marker={editing}
          onClose={() => setEditing(null)}
        />
      )}
    </Card>
  );
}

function ProgressTrack({
  targetHours,
  totalMinutes,
  markers,
  onSelectMarker,
}: {
  targetHours: number;
  totalMinutes: number;
  markers: Marker[];
  onSelectMarker: (m: Marker) => void;
}) {
  const pct = (h: number) => Math.min(100, Math.max(0, (h / targetHours) * 100));
  const done = totalMinutes / 60;
  const donePct = pct(done);

  const step = targetHours / 40;
  const ticks: number[] = [];
  if (step > 0) {
    for (let h = done + step; h < targetHours; h += step) {
      if (!markers.some((m) => Math.abs(h - m.hourMark) < step / 2)) {
        ticks.push(h);
      }
    }
  }

  const reachedMarkers = markers.filter((m) => m.hourMark <= done && m.hourMark < targetHours);
  const unreachedMarkers = markers.filter((m) => m.hourMark > done);
  const labelMarkers = markers.filter((m) => m.hourMark < targetHours);

  return (
    <div className="relative mx-1 h-[92px]">
      <span className="tabular absolute top-0 right-0 text-xs text-muted-foreground">
        {targetHours}h
      </span>

      <div
        role="img"
        aria-label={`${formatHours(totalMinutes)} of ${targetHours}h`}
        className="absolute inset-x-0 top-[22px] h-10"
      >
        {done > 0 && (
          <div
            className="absolute inset-y-0 left-0 rounded-[10px] shadow-[inset_0_1px_0_rgb(255_255_255/0.18)]"
            style={{
              width: `calc(${donePct}% - 6px)`,
              background:
                "linear-gradient(90deg, color-mix(in oklch, var(--brand) 82%, black), var(--brand) 70%, color-mix(in oklch, var(--brand) 80%, white))",
            }}
          >
            {donePct >= 12 && (
              <span className="tabular absolute top-1/2 right-2 -translate-y-1/2 rounded-md bg-white/15 px-1.5 text-xs text-white">
                {Math.round(donePct)}%
              </span>
            )}
            {done > 0 &&
              reachedMarkers.map((m) => (
                <span
                  key={m.hourMark}
                  className="absolute top-2 bottom-2 w-0.5 rounded bg-white/35"
                  style={{ left: `${(m.hourMark / done) * 100}%` }}
                />
              ))}
          </div>
        )}

        <div
          aria-hidden
          className="absolute -top-[14px] bottom-0 -ml-[1.5px] w-[3px] rounded bg-brand"
          style={{ left: `${donePct}%` }}
        >
          <span className="absolute -top-[5px] left-1/2 size-[11px] -translate-x-1/2 rounded-full bg-brand ring-[3px] ring-surface-2" />
        </div>

        {ticks.map((h, i) => (
          <span
            key={i}
            aria-hidden
            className="absolute top-1.5 bottom-1.5 -ml-[1.5px] w-[3px] rounded-sm bg-border-strong"
            style={{ left: `${pct(h)}%` }}
          />
        ))}

        {unreachedMarkers.map((m) => {
          const isTarget = m.hourMark === targetHours;
          return (
            <span
              key={m.hourMark}
              aria-hidden
              className={cn(
                "absolute -ml-[1.5px] w-[3px] rounded-sm",
                isTarget ? "-top-[22px] bottom-0" : "-top-1 -bottom-1",
                m.next ? "bg-warning" : "bg-subtle-foreground"
              )}
              style={{ left: `${pct(m.hourMark)}%` }}
            />
          );
        })}
      </div>

      <div className="absolute inset-x-0 top-[72px]">
        {labelMarkers.map((m, i) => {
          const pos = pct(m.hourMark);
          const alignClass =
            i === 0 ? "translate-x-0" : pos > 90 ? "-translate-x-full" : "-translate-x-1/2";
          return (
            <button
              key={m.hourMark}
              type="button"
              onClick={() => onSelectMarker(m)}
              title={m.reached && m.label ? m.label : undefined}
              aria-label={m.label ? `${m.hourMark}h milestone: ${m.label}` : `Name the ${m.hourMark}h milestone`}
              style={{ left: `${pos}%` }}
              className={cn(
                "group absolute top-0 rounded-sm text-xs whitespace-nowrap outline-none focus-visible:ring-[3px] focus-visible:ring-ring",
                alignClass
              )}
            >
              <span
                className={cn(
                  "tabular",
                  m.next
                    ? "text-warning"
                    : m.reached
                      ? "text-muted-foreground"
                      : "text-subtle-foreground"
                )}
              >
                {m.hourMark}h
              </span>
              {m.reached ? (
                // Reached: hour + check only (name on hover) so neighbours don't collide.
                <span className="ml-1 hidden text-subtle-foreground sm:inline">✓</span>
              ) : m.label ? (
                <span
                  className={cn(
                    "ml-1 hidden sm:inline",
                    m.next ? "text-foreground" : "text-muted-foreground"
                  )}
                >
                  {m.label}
                </span>
              ) : (
                // Unnamed: "+ name" only on hover/focus, so it doesn't crowd its neighbours.
                <span className="ml-1 hidden text-subtle-foreground group-hover:text-foreground sm:group-hover:inline sm:group-focus-visible:inline">
                  + name
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function RenameMilestoneDialog({
  sandboxId,
  marker,
  onClose,
}: {
  sandboxId: string;
  marker: Marker;
  onClose: () => void;
}) {
  const [label, setLabel] = useState(marker.label ?? "");
  const setMilestone = useSetMilestone(sandboxId);

  const submit = (nextLabel: string | null) => {
    const trimmed = nextLabel?.trim() || null;
    onClose();
    if (trimmed === marker.label) return;
    setMilestone.mutate(
      { hourMark: marker.hourMark, label: trimmed },
      { onError: () => toast.error("Couldn't save the milestone name") }
    );
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{marker.hourMark}h milestone</DialogTitle>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit(label);
          }}
          className="grid gap-4"
        >
          <Input
            autoFocus
            value={label}
            maxLength={60}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="e.g. First working prototype"
            aria-label="Milestone name"
          />
          <DialogFooter>
            {marker.label && (
              <Button
                type="button"
                variant="outline"
                onClick={() => submit(null)}
                className="sm:mr-auto"
              >
                Clear
              </Button>
            )}
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="brand">
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
