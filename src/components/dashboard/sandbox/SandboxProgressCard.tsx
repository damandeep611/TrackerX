"use client";

import { type Ref, useState } from "react";
import { motion } from "motion/react";
import { toast } from "react-hot-toast";
import { Card } from "@/components/ui/card";
import { AnimatedNumber, RollingText } from "@/components/ui/metric";
import { useSetMilestone } from "@/hooks/useSandbox";
import { errorText } from "@/lib/action-result";
import { formatDuration } from "@/lib/duration";
import { daysBetween, etaAtPace, formatDay, formatHours, weeklyPace, type SkillInsights } from "@/lib/insights";
import type { Marker } from "@/lib/milestones";
import { cn } from "@/lib/utils";
import { MILESTONE_STEP_HOURS, type SandboxLog } from "@/types/sandbox";
import { SWEEP, at, dayText, passedAt, sweepEase, useEntrance, usePointed } from "./entrance";
import { SessionLogBar, useSessionDraft } from "./SessionLogBar";

/** Most hour labels under the ruler (0h and the target always show). */
const MAX_SCALE_LABELS = 6;
/** Seconds before the ruler starts drawing. */
const DELAY = 0.15;

/**
 * Top of a sandbox's page: the total, the ruler (the target split into its
 * milestone stretches, every session a mark as wide as its time, a line at the
 * total, a dashed block where the session being entered will land) and the line
 * that logs a session.
 */
export function SandboxProgressCard({
  sandbox,
  insights,
  markers,
  logs,
  durationRef,
  onLogged,
}: {
  sandbox: { id: string; name: string; targetHours: number };
  insights: SkillInsights;
  /** Every stretch's end, the target last (`stretchMarkers`). */
  markers: Marker[];
  /** Newest first (as loaded); may stop short of the oldest sessions. */
  logs: SandboxLog[];
  durationRef: Ref<HTMLInputElement>;
  onLogged: () => void;
}) {
  const form = useSessionDraft(logs.find((l) => l.title)?.title ?? null);
  // From the sessions, so it moves the moment one is logged.
  const week = logs.reduce((sum, l) => (daysBetween(l.date, insights.today) < 7 ? sum + l.minutes : sum), 0);

  return (
    <Card className="gap-0 p-0">
      <div className="px-4 pt-4 pb-4 sm:px-5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <p>
            <AnimatedNumber
              value={insights.totalMinutes}
              format={formatHours}
              className="text-[28px] leading-9 font-medium tracking-tight text-foreground"
            />{" "}
            of {sandbox.targetHours}h
          </p>
          <p className="text-[13px]">
            <RollingText value={week > 0 ? formatDuration(week) : "Nothing"} className="tabular text-foreground" /> in the last 7 days
          </p>
        </div>
        <SessionRuler sandbox={sandbox} insights={insights} markers={markers} logs={logs} next={form.ready ?? 0} />
      </div>
      <SessionLogBar
        sandboxId={sandbox.id}
        sandboxName={sandbox.name}
        logs={logs}
        form={form}
        durationRef={durationRef}
        onLogged={onLogged}
      />
    </Card>
  );
}

function SessionRuler({
  sandbox: { id: sandboxId, targetHours },
  insights,
  markers,
  logs,
  next,
}: {
  sandbox: { id: string; targetHours: number };
  insights: SkillInsights;
  markers: Marker[];
  logs: SandboxLog[];
  /** Minutes about to be logged. */
  next: number;
}) {
  const { index, handlers } = usePointed();
  const playing = useEntrance(DELAY);
  const total = insights.totalMinutes;
  const target = targetHours * 60;
  const pct = (min: number) => Math.min(100, Math.max(0, (min / target) * 100));

  const bands = markers.map((marker, i) => ({ marker, from: (markers[i - 1]?.hourMark ?? 0) * 60, to: marker.hourMark * 60 }));
  const current = bands.find((b) => total < b.to) ?? null;

  // Oldest first, laid end to end. Time from sessions that aren't loaded goes first, as one block.
  const ordered = [...logs].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
  const earlier = Math.max(0, total - ordered.reduce((s, l) => s + l.minutes, 0));
  const marks: { log: SandboxLog; from: number; to: number }[] = [];
  for (const log of ordered) {
    const from = marks.at(-1)?.to ?? earlier;
    marks.push({ log, from, to: from + log.minutes });
  }
  const drawnAt = (min: number) => at(playing ? DELAY + passedAt(total > 0 ? min / total : 0) : 0);

  // Hour labels: every stretch, thinned out to MAX_SCALE_LABELS.
  const every = Math.ceil(markers.length / (MAX_SCALE_LABELS - 1));
  const scale = [0, ...markers.filter((_, i) => (i + 1) % every === 0 || i === markers.length - 1).map((m) => m.hourMark)];

  const left = current ? current.to - total : 0;
  const eta = current ? etaAtPace(insights.today, left, weeklyPace(insights)) : null;
  const pointed = index === null ? undefined : marks[index]?.log;

  return (
    <>
      <div className="relative mt-3 h-6">
        {bands.map((b) => (
          <StretchName
            key={b.to}
            sandboxId={sandboxId}
            marker={b.marker}
            isCurrent={b === current}
            quiet={bands.length > 6}
            left={pct(b.from)}
            width={pct(b.to) - pct(b.from)}
          />
        ))}
      </div>

      <div
        role="img"
        aria-label={`${formatHours(total)} of ${targetHours}h in ${logs.length} sessions`}
        className="relative mt-1 h-11 rounded-lg bg-surface-3/55"
        {...handlers}
      >
        {bands.map((b) => (
          <span
            key={b.to}
            className={cn(
              "absolute inset-y-0 border-border-strong/80",
              b.to !== target && "border-r",
              b === current && "tint-in bg-brand/[0.08]"
            )}
            style={{ left: `${pct(b.from)}%`, width: `${pct(b.to) - pct(b.from)}%`, ...(b === current ? drawnAt(total) : {}) }}
          />
        ))}
        {earlier > 0 && (
          <span className="tint-in absolute inset-y-3 left-0 rounded-[2px] bg-brand/35" style={{ width: `${pct(earlier)}%`, ...at(DELAY) }} />
        )}
        {marks.map((m, i) => (
          <span
            key={m.log.key ?? m.log.id}
            data-i={i}
            // Full height, so a small mark is easy to hit; the mark itself is inside.
            className="group/mark absolute inset-y-0 flex items-center"
            style={{ left: `${pct(m.from)}%`, width: `max(2px, calc(${pct(m.to) - pct(m.from)}% - 1px))` }}
          >
            <span
              className={cn(
                "mark-in w-full rounded-[2px] transition-[height,background-color] duration-150 group-hover/mark:h-8 group-hover/mark:bg-foreground",
                i % 2 ? "h-[18px]" : "h-[22px]",
                !current || m.from >= current.from ? "tone-bar" : "tone-bar [--tone:color-mix(in_oklab,var(--brand-fill)_55%,transparent)]"
              )}
              style={drawnAt(m.from)}
            />
          </span>
        ))}
        {next > 0 && total < target && (
          <span
            className="tint-in pointer-events-none absolute inset-y-2.5 rounded-[3px] border border-dashed border-brand/80 bg-brand/15 transition-[left,width] duration-300 ease-out"
            style={{ left: `${pct(total)}%`, width: `${pct(total + next) - pct(total)}%`, ...at(playing ? DELAY + SWEEP : 0) }}
          />
        )}
        {total < target && (
          <motion.span
            className="pointer-events-none absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded-full bg-foreground"
            initial={{ left: "0%", opacity: 0 }}
            animate={{ left: `${pct(total)}%`, opacity: 1 }}
            transition={{
              left: { duration: playing ? SWEEP : 0.6, ease: sweepEase, delay: playing ? DELAY : 0 },
              opacity: { duration: 0.2, delay: playing ? DELAY : 0 },
            }}
          />
        )}
      </div>

      <div className="tabular relative mt-1.5 h-4 text-[11px] text-subtle-foreground dark:text-muted-foreground/80" aria-hidden>
        {scale.map((h, i) => (
          <span
            key={h}
            className={cn("absolute", i > 0 && (i === scale.length - 1 ? "-translate-x-full" : "-translate-x-1/2"))}
            style={{ left: `${pct(h * 60)}%` }}
          >
            {h}h
          </span>
        ))}
      </div>

      <p className="mt-1.5 truncate text-[13px] leading-5 text-muted-foreground">
        {pointed ? (
          <>
            <span className="text-foreground">{pointed.title ?? "Untitled session"}</span>, {dayText(pointed.date)},{" "}
            <span className="tabular">{formatDuration(pointed.minutes)}</span>
          </>
        ) : current ? (
          <>
            <span className="font-medium text-foreground">{stretchName(current, bands.length)}</span>,{" "}
            <RollingText value={formatDuration(left)} className="tabular" /> to go
            {eta && `, around ${formatDay(eta, insights.today)}`}
          </>
        ) : (
          <>
            <span className="font-medium text-success">Target reached</span> in {logs.length} sessions
          </>
        )}
      </p>
    </>
  );
}

const stretchName = (b: { marker: Marker; from: number; to: number }, count: number) =>
  b.marker.label ?? (count > 1 ? `${b.from / 60} to ${b.to / 60}h` : "Target");

/** A stretch's name over the ruler. Click to rename it in place: Enter saves, Esc cancels, empty clears. */
function StretchName({
  sandboxId,
  marker,
  isCurrent,
  quiet,
  left,
  width,
}: {
  sandboxId: string;
  marker: Marker;
  isCurrent: boolean;
  /** Many stretches: "+ name" only shows on hover. */
  quiet: boolean;
  left: number;
  width: number;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const setMilestone = useSetMilestone(sandboxId);
  const place = { left: `${left}%`, width: `${width}%` };

  // Names are saved per 20h marker; a shorter last stretch can't have one.
  if (marker.hourMark % MILESTONE_STEP_HOURS !== 0) return null;

  if (draft !== null) {
    const save = () => {
      const label = draft.trim() || null;
      setDraft(null);
      if (label === marker.label) return;
      setMilestone.mutate(
        { hourMark: marker.hourMark, label },
        { onError: (e) => toast.error(errorText(e, "Couldn't save the name")) }
      );
    };
    return (
      <input
        autoFocus
        value={draft}
        maxLength={60}
        placeholder="Name it"
        aria-label={`Name of the stretch to ${marker.hourMark}h`}
        onChange={(e) => setDraft(e.target.value)}
        onFocus={(e) => e.currentTarget.select()}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") setDraft(null);
        }}
        className="absolute top-0 z-10 h-6 min-w-28 rounded-md bg-surface-3 px-1.5 text-center text-xs text-foreground outline-none focus:ring-1 focus:ring-border-strong"
        // Near the right end the wider field grows to the left instead.
        style={left + width > 99 ? { right: 0, width: `${width}%` } : place}
      />
    );
  }
  return (
    <button
      type="button"
      onClick={() => setDraft(marker.label ?? "")}
      aria-label={marker.label ? `Rename ${marker.label}, up to ${marker.hourMark}h` : `Name the stretch to ${marker.hourMark}h`}
      title={marker.label ?? undefined}
      className={cn(
        "absolute top-0 h-6 truncate rounded-md px-1 text-center text-xs transition-[background-color,color,opacity] outline-none hover:bg-surface-3 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring",
        isCurrent ? "text-foreground" : "text-muted-foreground",
        !marker.label && (quiet ? "opacity-0 hover:opacity-100 focus-visible:opacity-100" : "opacity-60 hover:opacity-100")
      )}
      style={place}
    >
      {marker.label ?? "+ name"}
    </button>
  );
}
