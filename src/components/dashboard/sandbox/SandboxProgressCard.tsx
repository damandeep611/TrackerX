"use client";

import { useState } from "react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Card, Well } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useSetMilestone } from "@/hooks/useSandbox";
import { formatDuration } from "@/lib/duration";
import { etaAtPace, formatDay, formatHours, weeklyPace, type SkillInsights } from "@/lib/insights";
import type { Marker } from "@/lib/milestones";
import { cn } from "@/lib/utils";
import type { SandboxLog } from "@/types/sandbox";

type SandboxProgressCardProps = {
  sandboxId: string;
  targetHours: number;
  insights: SkillInsights;
  markers: Marker[];
  /** Newest first (as loaded); may stop short of the oldest sessions. */
  logs: SandboxLog[];
};

/** Most hour labels under the ruler (0h and the target always show). */
const MAX_SCALE_LABELS = 6;

/**
 * Overview of a sandbox: four stat tiles, then the ruler: the target split into
 * its milestone stretches (named above, hours below), every session drawn as a
 * mark as wide as the time it added, and a line at the total. Stretch names
 * are buttons that rename the milestone.
 */
export function SandboxProgressCard({ sandboxId, targetHours, insights, markers, logs }: SandboxProgressCardProps) {
  const [editing, setEditing] = useState<Marker | null>(null);

  const totalMinutes = insights.totalMinutes;
  const nextMarker = markers.find((m) => m.next);
  const targetReached = totalMinutes >= targetHours * 60 || !nextMarker;
  const remaining = nextMarker ? Math.max(0, nextMarker.hourMark * 60 - totalMinutes) : 0;
  const pace = weeklyPace(insights);
  const etaDate = nextMarker ? etaAtPace(insights.today, remaining, pace) : null;
  const when = etaDate ? formatDay(etaDate, insights.today) : null;
  const perSession = logs.length > 0 ? logs.reduce((s, l) => s + l.minutes, 0) / logs.length : 0;

  const stats: Array<{ label: string; value: string; sub: string; accent?: boolean }> = [
    { label: "Total", value: formatHours(totalMinutes), sub: `of ${targetHours}h` },
    {
      label: "This week",
      value: formatDuration(insights.last7.minutes),
      sub: pace > 0 ? `${formatDuration(Math.round(pace))} a week lately` : "no recent pace yet",
    },
    {
      label: "Per session",
      value: logs.length > 0 ? formatDuration(Math.round(perSession)) : "—",
      sub: `${logs.length} session${logs.length === 1 ? "" : "s"}`,
    },
    targetReached
      ? { label: "Target", value: "Reached", sub: `${formatHours(totalMinutes)} logged`, accent: true }
      : {
          label: "Next marker",
          value: formatDuration(remaining),
          sub: `${nextMarker.label ?? `${nextMarker.hourMark}h marker`}${when ? `, around ${when}` : ""}`,
          accent: true,
        },
  ];

  return (
    <Card>
      <Well className="p-4 sm:p-5">
        <dl className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          {stats.map((s) => (
            <div key={s.label} className="min-w-0 rounded-xl bg-surface-3/60 px-3 py-2.5">
              <dt className="text-xs text-muted-foreground">{s.label}</dt>
              <dd className={cn("tabular mt-1 text-xl", s.accent ? "text-brand" : "text-foreground")}>{s.value}</dd>
              <dd className="mt-0.5 truncate text-xs text-muted-foreground" title={s.sub}>
                {s.sub}
              </dd>
            </div>
          ))}
        </dl>

        <SessionRuler
          targetHours={targetHours}
          totalMinutes={totalMinutes}
          markers={markers}
          logs={logs}
          onSelectMarker={setEditing}
        />
      </Well>

      {editing && <RenameMilestoneDialog sandboxId={sandboxId} marker={editing} onClose={() => setEditing(null)} />}
    </Card>
  );
}

function SessionRuler({
  targetHours,
  totalMinutes,
  markers,
  logs,
  onSelectMarker,
}: {
  targetHours: number;
  totalMinutes: number;
  markers: Marker[];
  logs: SandboxLog[];
  onSelectMarker: (m: Marker) => void;
}) {
  const targetMin = targetHours * 60;
  const pct = (min: number) => Math.min(100, Math.max(0, (min / targetMin) * 100));

  // Stretches between markers; the last marker is the target.
  const stops = markers.filter((m) => m.hourMark <= targetHours);
  const bands = stops.map((m, i) => ({
    marker: m,
    from: (i === 0 ? 0 : stops[i - 1].hourMark) * 60,
    to: m.hourMark * 60,
  }));
  const current = bands.findIndex((b) => totalMinutes < b.to);

  // Sessions oldest first, laid end to end. Time from sessions not loaded goes first, as one block.
  const ordered = [...logs].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
  const loaded = ordered.reduce((s, l) => s + l.minutes, 0);
  const earlier = Math.max(0, totalMinutes - loaded);
  const marks: Array<{ id: string; from: number; to: number }> = [];
  for (const l of ordered) {
    const from = marks.at(-1)?.to ?? earlier;
    marks.push({ id: l.id, from, to: from + l.minutes });
  }
  const bandStart = current >= 0 ? bands[current].from : targetMin;
  const inBand = (b: (typeof bands)[number]) => marks.filter((m) => m.from >= b.from && m.from < b.to).length;

  // Hour labels: every marker, thinned out to MAX_SCALE_LABELS.
  const every = Math.ceil(stops.length / (MAX_SCALE_LABELS - 1));
  const scale = [0, ...stops.filter((_, i) => (i + 1) % every === 0 || i === stops.length - 1).map((m) => m.hourMark)];

  const prev = current > 0 ? bands[current - 1] : null;
  const prevName = prev ? (prev.marker.label ?? `the ${prev.marker.hourMark}h marker`) : null;
  const caption =
    current < 0
      ? `Each mark is a session, as wide as the time it added. ${logs.length} sessions got you to ${targetHours}h.`
      : `Each mark is a session, as wide as the time it added.${
          prevName ? ` The stretch to ${prevName} took ${inBand(prev!)} sessions;` : ""
        } ${prevName ? "this" : "This"} one has ${inBand(bands[current])} so far.`;

  return (
    <div className="mt-6">
      <div className="relative h-5">
        {bands.map((b, i) => {
          const m = b.marker;
          const isCurrent = i === current;
          return (
            <button
              key={m.hourMark}
              type="button"
              onClick={() => onSelectMarker(m)}
              aria-label={m.label ? `${m.hourMark}h milestone: ${m.label}` : `Name the ${m.hourMark}h milestone`}
              title={m.label ?? undefined}
              className="group absolute top-0 truncate rounded-sm px-1 text-center text-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
              style={{ left: `${pct(b.from)}%`, width: `${pct(b.to) - pct(b.from)}%` }}
            >
              {m.label ? (
                <span className={isCurrent ? "text-foreground" : "text-muted-foreground"}>{m.label}</span>
              ) : (
                <span className="text-subtle-foreground opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100">
                  + name
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div
        role="img"
        aria-label={`${formatHours(totalMinutes)} of ${targetHours}h in ${logs.length} sessions`}
        className="relative mt-1.5 h-10 rounded-lg bg-surface-3/50"
      >
        {bands.map((b, i) => (
          <span
            key={b.to}
            aria-hidden
            className={cn(
              "absolute inset-y-0 border-r border-border last:border-r-0",
              i === current && "bg-brand/[0.07]"
            )}
            style={{ left: `${pct(b.from)}%`, width: `${pct(b.to) - pct(b.from)}%` }}
          />
        ))}
        {earlier > 0 && (
          <span
            aria-hidden
            className="absolute inset-y-3 rounded-[2px] bg-brand/40"
            style={{ left: 0, width: `${pct(earlier)}%` }}
          />
        )}
        {marks.map((m, i) => (
          <span
            key={m.id}
            aria-hidden
            className={cn(
              "absolute rounded-[2px]",
              i % 2 ? "inset-y-3" : "inset-y-2.5",
              m.from >= bandStart ? "bg-brand" : "bg-brand/50"
            )}
            // A hairline gap between sessions, so neighbours stay apart.
            style={{ left: `${pct(m.from)}%`, width: `max(2px, calc(${pct(m.to) - pct(m.from)}% - 1px))` }}
          />
        ))}
        {totalMinutes > 0 && totalMinutes < targetMin && (
          <span
            aria-hidden
            className="absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded-full bg-foreground"
            style={{ left: `${pct(totalMinutes)}%` }}
          />
        )}
      </div>

      <div className="tabular relative mt-1.5 h-4 text-[11px] text-subtle-foreground" aria-hidden>
        {scale.map((h, i) => (
          <span
            key={h}
            className="absolute"
            style={{
              left: `${pct(h * 60)}%`,
              transform: i === 0 ? undefined : i === scale.length - 1 ? "translateX(-100%)" : "translateX(-50%)",
            }}
          >
            {h}h
          </span>
        ))}
      </div>

      <p className="mt-3 text-[13px] text-muted-foreground">{caption}</p>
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
