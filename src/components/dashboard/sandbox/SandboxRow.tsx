"use client";

import { useEffect, useRef, type PointerEvent, type ReactNode } from "react";
import Link, { useLinkStatus } from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { Check, Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { IconBadge } from "@/components/ui/icon-badge";
import { AnimatedNumber } from "@/components/ui/metric";
import { formatDuration } from "@/lib/duration";
import { daysBetween, formatHours } from "@/lib/insights";
import { stretchMarkers } from "@/lib/milestones";
import { duration, ease } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { SandboxRuler, SandboxSummary } from "@/types/sandbox";
import { SWEEP, at, dayText, passedAt, sweepEase, useEntrance, usePointed } from "./entrance";
import { QuickLogChips } from "./QuickLog";

type RowProps = {
  sandbox: SandboxSummary;
  /** Undefined until loaded: the total then shows as one block. */
  ruler?: SandboxRuler;
  today: string;
  /** Seconds before this row's marks start drawing (the page's entrance). */
  delay: number;
  logging: boolean;
  onLogging: (open: boolean) => void;
};

const upper = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function agoText(lastLogged: string | null, today: string) {
  if (!lastLogged) return "no sessions yet";
  const d = daysBetween(lastLogged, today);
  if (d <= 0) return "today";
  if (d === 1) return "yesterday";
  if (d < 14) return `${d} days ago`;
  if (d < 60) return `${Math.round(d / 7)} weeks ago`;
  return `${Math.round(d / 30)} months ago`;
}

const addDays = (key: string, n: number) =>
  new Date(Date.parse(`${key}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** An active sandbox: name, its session ruler, the last 14 days, the total and a + to log. */
export function SandboxRow({ sandbox, ruler, today, delay, logging, onLogging }: RowProps) {
  const sessions = ruler?.sessions.length ?? 0;
  return (
    <div className="group relative grid grid-cols-[minmax(0,1fr)_auto_2rem] items-center gap-x-3 gap-y-3 px-4 py-3.5 transition-colors has-aria-expanded:bg-card! hover:bg-foreground/[0.018] sm:grid-cols-[minmax(0,10rem)_minmax(0,1fr)_auto_2rem] sm:gap-x-4 lg:grid-cols-[minmax(0,10.5rem)_minmax(0,1fr)_6.5rem_6rem_2rem] xl:grid-cols-[minmax(0,12.5rem)_minmax(0,1fr)_7rem_6.5rem_2rem] xl:gap-x-6">
      <div className="flex min-w-0 items-center gap-3">
        <IconBadge
          icon={sandbox.icon}
          hints={[sandbox.name]}
          className="size-8 transition-transform duration-200 ease-out group-hover:scale-105 [&_svg]:size-4"
        />
        <div className="min-w-0">
          <NameLink sandbox={sandbox} className="font-semibold" />
          <p className="truncate text-xs text-muted-foreground">{upper(agoText(sandbox.lastLogged, today))}</p>
        </div>
      </div>

      <div className="max-sm:order-1 max-sm:col-span-3">
        <Ruler sandbox={sandbox} ruler={ruler} delay={delay} />
      </div>

      <div className="hidden lg:block">
        <Days sandbox={sandbox} today={today} delay={delay} />
      </div>

      <div className="text-right text-xs text-muted-foreground">
        <p className="whitespace-nowrap">
          <AnimatedNumber value={sandbox.totalMinutes} format={formatHours} className="text-[17px] font-medium text-foreground" /> of{" "}
          {sandbox.targetHours}h
        </p>
        <p className="mt-0.5 whitespace-nowrap">
          {sessions} {sessions === 1 ? "session" : "sessions"}
        </p>
      </div>

      <LogButton sandbox={sandbox} open={logging} onOpen={onLogging} overRuler />
    </div>
  );
}

/** A quiet or finished sandbox: one short line with its progress as ticks. */
export function SandboxLine({ sandbox, today, delay, logging, onLogging, finished = false }: RowProps & { finished?: boolean }) {
  return (
    <div className="group relative grid h-12 grid-cols-[1.25rem_minmax(0,1fr)_auto_2rem] items-center gap-x-3 px-4 transition-colors has-aria-expanded:bg-card! hover:bg-foreground/[0.018] sm:grid-cols-[1.25rem_minmax(0,1fr)_auto_10rem_2rem] sm:gap-x-4">
      <IconBadge
        icon={sandbox.icon}
        hints={[sandbox.name]}
        muted
        className="size-5 [&_svg]:size-[11px]"
      />
      <NameLink sandbox={sandbox} className="text-[13px] font-medium" />
      {finished ? (
        <span className="flex items-center gap-1.5 text-xs text-success">
          <Check className="mark-in size-3.5" style={at(delay + SWEEP * 0.7)} aria-hidden />
          Reached {sandbox.targetHours}h
        </span>
      ) : (
        <span className="text-xs text-muted-foreground">{upper(agoText(sandbox.lastLogged, today))}</span>
      )}
      <div className="hidden sm:block">
        <ProgressTicks sandbox={sandbox} delay={delay} />
      </div>
      {!finished && <LogButton sandbox={sandbox} open={logging} onOpen={onLogging} />}
    </div>
  );
}

/** Stretched over the whole row; the ruler, days and + sit above it. */
function NameLink({ sandbox, className }: { sandbox: SandboxSummary; className?: string }) {
  return (
    <h3 className={cn("min-w-0 text-sm text-foreground", className)}>
      <Link
        href={`/dashboard/sandbox/${sandbox.id}`}
        className="flex items-center gap-1.5 outline-none after:absolute after:inset-0 focus-visible:after:ring-[3px] focus-visible:after:ring-ring focus-visible:after:ring-inset"
      >
        <span className="truncate" title={sandbox.name}>
          {sandbox.name}
        </span>
        <Pending />
      </Link>
    </h3>
  );
}

/** Must render inside the <Link> to read its pending state. */
function Pending() {
  const { pending } = useLinkStatus();
  return pending ? <Loader2 className="size-3.5 shrink-0 animate-spin text-muted-foreground" aria-hidden /> : null;
}

/** Charts sit above the row's link so they can be pointed at; a click still opens the sandbox. */
function ChartLink({ sandbox, className, children, ...props }: { sandbox: SandboxSummary; className?: string; children: ReactNode; onPointerOver: (e: PointerEvent) => void; onPointerLeave: () => void }) {
  return (
    <Link href={`/dashboard/sandbox/${sandbox.id}`} tabIndex={-1} aria-hidden className={cn("relative z-10 block", className)} {...props}>
      {children}
    </Link>
  );
}

/**
 * The target split into its milestone stretches, every session a mark as wide
 * as its time, and a line at the total. Pointing at a mark puts its day and
 * length in the line under the ruler.
 */
function Ruler({ sandbox, ruler, delay }: { sandbox: SandboxSummary; ruler?: SandboxRuler; delay: number }) {
  const { index, handlers } = usePointed();
  const playing = useEntrance(delay);
  const { totalMinutes, targetHours } = sandbox;
  const target = targetHours * 60;
  const pct = (min: number) => Math.min(100, Math.max(0, (min / target) * 100));

  const markers = stretchMarkers(targetHours, totalMinutes, ruler?.milestones ?? []);
  const bands = markers.map((m, i) => ({ label: m.label, from: (markers[i - 1]?.hourMark ?? 0) * 60, to: m.hourMark * 60 }));
  const current = bands.find((b) => totalMinutes < b.to) ?? null;

  const sessions = ruler?.sessions ?? [];
  // Time from sessions that aren't loaded goes first, as one block.
  const earlier = Math.max(0, totalMinutes - sessions.reduce((s, [, m]) => s + m, 0));
  const marks: { from: number; to: number }[] = [];
  for (const [, minutes] of sessions) {
    const from = marks.at(-1)?.to ?? earlier;
    marks.push({ from, to: from + minutes });
  }
  const drawnAt = (min: number) => at(playing ? delay + passedAt(totalMinutes > 0 ? min / totalMinutes : 0) : 0);

  const pointed = index === null ? undefined : sessions[index];
  return (
    <>
      <span className="sr-only">
        {formatHours(totalMinutes)} of {targetHours}h in {sessions.length} sessions
      </span>
      <ChartLink sandbox={sandbox} className="h-[30px] rounded-[7px] bg-surface-3/55" {...handlers}>
        {bands.map((b) => (
          <span
            key={b.to}
            className={cn(
              "absolute inset-y-0 border-r border-border-strong/80 last-of-type:border-r-0",
              b.to === target && "border-r-0",
              b === current && "tint-in bg-brand/[0.08]"
            )}
            style={{ left: `${pct(b.from)}%`, width: `${pct(b.to) - pct(b.from)}%`, ...(b === current ? drawnAt(totalMinutes) : {}) }}
          />
        ))}
        {earlier > 0 && (
          <span className="tint-in absolute inset-y-2.5 left-0 rounded-[2px] bg-brand/35" style={{ width: `${pct(earlier)}%`, ...at(delay) }} />
        )}
        {marks.map((m, i) => (
          <span
            key={i}
            data-i={i}
            // Full height, so a small mark is easy to hit; the mark itself is inside.
            className="group/mark absolute inset-y-0 flex items-center"
            style={{ left: `${pct(m.from)}%`, width: `max(2px, calc(${pct(m.to) - pct(m.from)}% - 1px))` }}
          >
            <span
              className={cn(
                "mark-in w-full rounded-[2px] transition-[height,background-color] duration-150 group-hover/mark:h-5 group-hover/mark:bg-foreground",
                i % 2 ? "h-2.5" : "h-3.5",
                !current || m.from >= current.from ? "tone-bar" : "tone-bar [--tone:color-mix(in_oklab,var(--brand-fill)_55%,transparent)]"
              )}
              style={drawnAt(m.from)}
            />
          </span>
        ))}
        {totalMinutes < target && (
          <motion.span
            className="pointer-events-none absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded-full bg-foreground"
            initial={{ left: "0%", opacity: 0 }}
            animate={{ left: `${pct(totalMinutes)}%`, opacity: 1 }}
            transition={{
              left: { duration: SWEEP, ease: sweepEase, delay: playing ? delay : 0 },
              opacity: { duration: 0.2, delay: playing ? delay : 0 },
            }}
          />
        )}
      </ChartLink>
      <div className="mt-1.5 flex h-4 justify-between gap-3 text-xs leading-4 text-muted-foreground">
        <span className="truncate" aria-hidden={!!pointed}>
          {pointed ? (
            <>
              <span className="text-foreground">{dayText(pointed[0])}</span>, <span className="tabular">{formatDuration(pointed[1])}</span>
            </>
          ) : (
            current && (
              <>
                <span className="text-foreground/85">
                  {current.label ?? (bands.length > 1 ? `${current.from / 60} to ${current.to / 60}h` : "Target")}
                </span>
                , <span className="tabular">{formatDuration(current.to - totalMinutes)}</span> to go
              </>
            )
          )}
        </span>
        <span className="tabular shrink-0 text-subtle-foreground dark:text-muted-foreground/80">{targetHours}h</span>
      </div>
    </>
  );
}

/** The last 14 days as thin bars. Pointing at one shows its day under them. */
function Days({ sandbox, today, delay }: { sandbox: SandboxSummary; today: string; delay: number }) {
  const { index, handlers } = usePointed();
  const playing = useEntrance(delay);
  const days = sandbox.daily14;
  const total = days.reduce((a, b) => a + b, 0);
  return (
    <>
      <span className="sr-only">{total > 0 ? formatDuration(total) : "Nothing"} in the last 14 days.</span>
      <ChartLink sandbox={sandbox} className="flex h-[30px] items-end" {...handlers}>
        {days.map((m, i) => (
          <span key={i} data-i={i} className="group/day flex h-full flex-1 items-end">
            <span
              className={cn(
                "mark-in w-[3px] origin-bottom rounded-full transition-[height,background-color] duration-300 group-hover/day:bg-foreground",
                m > 0 ? "bg-brand" : "bg-border-strong"
              )}
              style={{ height: m > 0 ? 6 + Math.min(m / 180, 1) * 22 : 3, ...at(playing ? delay + 0.25 + i * 0.035 : 0) }}
            />
          </span>
        ))}
      </ChartLink>
      <p className="mt-1.5 h-4 truncate text-xs leading-4 text-muted-foreground" aria-hidden>
        {index === null ? (
          <>
            <span className="tabular">{formatDuration(total) || "0m"}</span> in 14 days
          </>
        ) : (
          <>
            <span className="text-foreground">{dayText(addDays(today, index - days.length + 1)).replace(/^\w+,? /, "")}</span>,{" "}
            <span className="tabular">{formatDuration(days[index]) || "none"}</span>
          </>
        )}
      </p>
    </>
  );
}

/** Progress as ticks (a line's small ruler): a taller one every fifth, white where you are. */
function ProgressTicks({ sandbox, delay }: { sandbox: SandboxSummary; delay: number }) {
  const count = 30;
  const share = Math.min(1, sandbox.totalMinutes / (sandbox.targetHours * 60));
  const reached = Math.min(count, Math.floor(share * count));
  return (
    <div
      role="img"
      aria-label={`${formatHours(sandbox.totalMinutes)} of ${sandbox.targetHours}h`}
      className="flex h-3.5 items-end justify-between"
    >
      {Array.from({ length: count + 1 }, (_, i) => {
        const here = i === reached && share < 1;
        return (
          <span
            key={i}
            className={cn(
              "mark-in w-0.5 origin-bottom rounded-full",
              here || i % 6 === 0 ? "h-3.5" : "h-2",
              here ? "bg-foreground" : i <= reached ? "bg-brand/70" : "bg-foreground/15"
            )}
            style={at(delay + i * 0.018)}
          />
        );
      })}
    </div>
  );
}

/** The +: opens one-tap amounts to its left. Esc closes them and gives the focus back. */
function LogButton({
  sandbox,
  open,
  onOpen,
  overRuler = false,
}: {
  sandbox: SandboxSummary;
  open: boolean;
  onOpen: (open: boolean) => void;
  /** In a full row, which has its ruler underneath on phones. */
  overRuler?: boolean;
}) {
  const chips = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (open) chips.current?.querySelector("button")?.focus({ preventScroll: true });
  }, [open]);
  const close = () => {
    onOpen(false);
    button.current?.focus({ preventScroll: true });
  };
  return (
    <div
      data-quick-log
      className="relative z-20 flex justify-end"
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) close();
      }}
    >
      <AnimatePresence>
        {open && (
          <motion.div
            ref={chips}
            // Covers what's beside it (on phones the ruler below, so the name stays readable), with a soft left edge.
            className={cn(
              "absolute top-1/2 right-8 flex -translate-y-1/2 items-center bg-linear-to-r from-transparent to-card to-[1.5rem] pr-1.5 pl-9",
              overRuler ? "h-[4.25rem] max-sm:top-[calc(100%+0.5rem)] max-sm:right-0 max-sm:h-16 max-sm:translate-y-0 max-sm:pr-0" : "h-11"
            )}
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 10 }}
            transition={{ duration: duration.fast, ease: ease.out }}
          >
            <QuickLogChips sandboxId={sandbox.id} sandboxName={sandbox.name} onLogged={close} />
          </motion.div>
        )}
      </AnimatePresence>
      <Button
        ref={button}
        variant="ghost"
        size="icon-sm"
        aria-label={open ? "Close" : `Log time on ${sandbox.name}`}
        aria-expanded={open}
        onClick={() => onOpen(!open)}
        className="group/log text-muted-foreground active:scale-90 aria-expanded:bg-surface-3 aria-expanded:text-foreground"
      >
        <Plus
          className={cn("transition-transform duration-200 ease-out", open ? "rotate-45" : "group-hover/log:rotate-90")}
        />
      </Button>
    </div>
  );
}
