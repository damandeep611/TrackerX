"use client";

import { useState, type CSSProperties } from "react";
import Link, { useLinkStatus } from "next/link";
import { motion } from "motion/react";
import { Check, Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { IconBadge } from "@/components/ui/icon-badge";
import { AnimatedNumber, RollingText } from "@/components/ui/metric";
import { formatDuration } from "@/lib/duration";
import { daysBetween, formatHours } from "@/lib/insights";
import { duration, ease } from "@/lib/motion";
import { currentStretch, dateAtPace, sandboxColors, sandboxStretches, stretchGoal } from "@/lib/sandbox-stack";
import { cn } from "@/lib/utils";
import type { SandboxShelfItem, SandboxSummary } from "@/types/sandbox";
import { agoText, QUICK_MINUTES, useSessions } from "./QuickLog";

/** No session for this many days: the column says so. */
const QUIET_DAYS = 14;

const finished = (s: SandboxSummary) => s.totalMinutes >= s.targetHours * 60;
/** The target beside it carries the unit: "85.6 / 120h". */
const bareHours = (minutes: number) => (minutes < 1 ? "0" : formatHours(minutes).replace(/h$/, ""));
const lastUsed = (s: SandboxSummary) => s.lastLogged ?? s.createdAt.slice(0, 10);

/**
 * The sandboxes side by side, each filling from the bottom toward its target. One is
 * open: its stretches, its last sessions and one-tap amounts to log. A click on another
 * opens that one instead. Under each other where there is no room for columns.
 */
export function SandboxShelf({
  sandboxes,
  shelf,
  today,
  onCreate,
}: {
  sandboxes: SandboxSummary[];
  /** Undefined while loading: the columns still show their totals. */
  shelf?: Record<string, SandboxShelfItem>;
  today: string;
  onCreate: () => void;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  // Until one is picked: the one worked on last, when the page opened.
  const [latest] = useState(
    () => [...sandboxes].sort((a, b) => Number(finished(a)) - Number(finished(b)) || lastUsed(b).localeCompare(lastUsed(a)))[0]?.id
  );
  const open = [picked, latest].find((id) => sandboxes.some((s) => s.id === id)) ?? sandboxes[0]?.id;
  const colors = sandboxColors(sandboxes);
  const columns = [...sandboxes].sort((a, b) => Number(finished(a)) - Number(finished(b)));

  return (
    <div className="@container h-full">
      <ul className="custom-scrollbar flex gap-2.5 overflow-x-auto p-4 @max-3xl:flex-col sm:p-6 @3xl:h-full @3xl:min-h-[32rem]">
        {columns.map((s, i) => (
          <Column
            key={s.id}
            sandbox={s}
            item={shelf?.[s.id]}
            color={colors[s.id]}
            today={today}
            order={i}
            open={s.id === open}
            onOpen={() => setPicked(s.id)}
          />
        ))}
        <li className="flex shrink-0 @3xl:w-14">
          <button
            type="button"
            onClick={onCreate}
            aria-label="New sandbox"
            className="group flex w-full items-center justify-center gap-2 rounded-[22px] border border-dashed border-border-strong text-sm text-muted-foreground transition-colors outline-none hover:border-foreground/40 hover:bg-card hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring @max-3xl:h-14"
          >
            <Plus className="size-5 transition-transform duration-300 ease-[var(--ease-out-soft)] group-hover:rotate-90" />
            <span className="@3xl:hidden">New sandbox</span>
          </button>
        </li>
      </ul>
    </div>
  );
}

function Column({
  sandbox,
  item,
  color,
  today,
  order,
  open,
  onOpen,
}: {
  sandbox: SandboxSummary;
  item?: SandboxShelfItem;
  color: string;
  today: string;
  order: number;
  open: boolean;
  onOpen: () => void;
}) {
  // The amount pointed at: a dashed block shows where it would land.
  const [adding, setAdding] = useState(0);
  const target = sandbox.targetHours * 60;
  const done = finished(sandbox);
  const pct = (minutes: number) => `${Math.min(100, (minutes / target) * 100)}%`;
  const stretches = sandboxStretches(sandbox.targetHours, sandbox.totalMinutes, item?.milestones ?? []).filter((s) => !s.beyond);
  const quiet = !done && daysBetween(lastUsed(sandbox), today) >= QUIET_DAYS;

  return (
    <li
      style={{ "--c": color } as CSSProperties}
      className={cn(
        "group relative isolate flex flex-col justify-between overflow-hidden rounded-[22px] border border-border bg-card p-5 shadow-panel transition-[flex-grow,min-width,border-color] duration-500 ease-[var(--ease-out-soft)] @3xl:basis-0",
        open ? "min-h-[30rem] @3xl:min-w-[26rem] @3xl:grow-[3.4]" : "hover:border-border-strong @max-3xl:flex-row @max-3xl:items-center @max-3xl:gap-4 @max-3xl:py-4 @3xl:min-w-36 @3xl:grow"
      )}
    >
      <span
        aria-hidden
        className="bar-in absolute inset-x-0 bottom-0 -z-10 bg-[color-mix(in_oklab,var(--c)_24%,transparent)] transition-[height,background-color] duration-700 ease-[var(--ease-out-soft)] [animation-duration:0.9s] group-hover:bg-[color-mix(in_oklab,var(--c)_29%,transparent)]"
        style={{ height: pct(sandbox.totalMinutes), "--at": `${order * 0.07}s` } as CSSProperties}
      />
      {open && adding > 0 && !done && (
        <span
          aria-hidden
          className="absolute inset-x-0 -z-10 border border-dashed border-(--c)/80 bg-(--c)/15"
          style={{ bottom: pct(sandbox.totalMinutes), height: `max(3px, ${pct(Math.min(adding, target - sandbox.totalMinutes))})` }}
        />
      )}
      {open &&
        stretches.slice(0, -1).map((s) => (
          <span
            key={s.to}
            aria-hidden
            className="tint-in absolute right-0 -z-10 w-24 border-t border-dashed border-foreground/20 pr-4 text-right text-xs leading-none text-muted-foreground @max-3xl:hidden"
            style={{ bottom: pct(s.to) }}
          >
            <span className="absolute right-4 bottom-1.5 max-w-36 truncate leading-4 @max-3xl:hidden">{s.label ?? `${s.hourMark}h`}</span>
          </span>
        ))}

      <div className={cn("min-w-0", !open && "@max-3xl:flex @max-3xl:flex-1 @max-3xl:items-center @max-3xl:gap-3")}>
        <IconBadge icon={sandbox.icon} hints={[sandbox.name]} color={color} className="transition-transform duration-300 ease-out group-hover:scale-105" />
        <div className={cn("mt-3.5 min-w-0", !open && "@max-3xl:mt-0")}>
        <h2
          className={cn(
            "leading-tight font-semibold tracking-tight break-words text-foreground transition-[font-size] duration-500 ease-[var(--ease-out-soft)]",
            open ? "line-clamp-2 text-[28px] @3xl:pr-24" : "line-clamp-3 text-base"
          )}
        >
          {sandbox.name}
        </h2>
        {open ? (
          <Standing sandbox={sandbox} item={item} today={today} />
        ) : done ? (
          <p className="mt-1.5 flex items-center gap-1 text-xs text-muted-foreground">
            <Check className="size-3.5" aria-hidden /> Finished
          </p>
        ) : (
          quiet && <p className="mt-1.5 text-xs text-muted-foreground">{sandbox.lastLogged ? `Last ${agoText(sandbox.lastLogged, today)}` : "Not started"}</p>
        )}
        </div>
      </div>

      <div className={cn("min-w-0", !open && "@max-3xl:shrink-0")}>
        {open && <LastSessions item={item} today={today} />}
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
          <p className="tabular leading-none whitespace-nowrap text-foreground/60">
            <AnimatedNumber
              value={sandbox.totalMinutes}
              format={bareHours}
              className={cn(
                "tracking-[-0.06em] text-foreground transition-[font-size] duration-500 ease-[var(--ease-out-soft)]",
                open ? "text-[46px]" : "text-2xl"
              )}
            />{" "}
            <span className="text-[13px]">/ {sandbox.targetHours.toLocaleString("en-US")}h</span>
          </p>
          {open && <Actions sandbox={sandbox} title={item?.recent[0]?.title ?? null} done={done} onPoint={setAdding} />}
        </div>
      </div>

      {!open && (
        <button
          type="button"
          onClick={onOpen}
          aria-label={`Show ${sandbox.name}`}
          className="absolute inset-0 cursor-pointer rounded-[22px] outline-none focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:ring-inset"
        />
      )}
    </li>
  );
}

/** What's in the open column rises in once it has made room. */
const appear = (delay: number) => ({
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: duration.slow, ease: ease.out, delay },
});

/** How long until the stretch is done, and when. */
function Standing({ sandbox, item, today }: { sandbox: SandboxSummary; item?: SandboxShelfItem; today: string }) {
  const stretches = sandboxStretches(sandbox.targetHours, sandbox.totalMinutes, item?.milestones ?? []);
  const now = stretches[currentStretch(stretches, sandbox.totalMinutes)];
  const left = now.to - sandbox.totalMinutes;
  const when = item ? dateAtPace(left, item.weeklyMinutes, today) : null;
  return (
    <motion.p {...appear(0.12)} className="mt-1.5 text-sm text-muted-foreground @3xl:pr-24">
      {now.beyond ? (
        `All ${sandbox.targetHours.toLocaleString("en-US")} hours are in.`
      ) : (
        <>
          <RollingText value={formatDuration(left)} className="tabular font-semibold text-foreground" /> to{" "}
          {now.label && "finish "}
          {stretchGoal(now, sandbox.targetHours)}
          {when && `, around ${when}`}
        </>
      )}
    </motion.p>
  );
}

function LastSessions({ item, today }: { item?: SandboxShelfItem; today: string }) {
  if (!item) return <div className="mb-6 h-32" />;
  if (item.recent.length === 0) {
    return <p className="mb-6 text-[13px] text-muted-foreground">No sessions yet. Log the first one below.</p>;
  }
  return (
    <motion.ul {...appear(0.2)} aria-label="Last sessions" className="mb-6 max-w-sm @3xl:w-[calc(100%-7rem)]">
      {item.recent.map((l, i) => (
        <li key={`${item.recent.length - i}-${l.date}-${l.minutes}`} className="flex items-baseline gap-3 py-1 text-[13px]">
          <span className={cn("min-w-0 flex-1 truncate", l.title ? "text-foreground" : "text-muted-foreground")}>{l.title ?? "Untitled session"}</span>
          <span className="shrink-0 text-xs text-muted-foreground">{agoText(l.date, today)}</span>
          <span className="tabular w-14 shrink-0 text-right text-foreground">{formatDuration(l.minutes)}</span>
        </li>
      ))}
    </motion.ul>
  );
}

function Actions({
  sandbox,
  title,
  done,
  onPoint,
}: {
  sandbox: SandboxSummary;
  /** What was worked on last: a one-tap amount goes on with it. */
  title: string | null;
  done: boolean;
  onPoint: (minutes: number) => void;
}) {
  const { submit } = useSessions(sandbox.id, sandbox.name);
  return (
    <motion.div {...appear(0.2)} className="flex flex-wrap gap-1.5" onPointerLeave={() => onPoint(0)}>
      {!done &&
        QUICK_MINUTES.map((m) => (
          <button
            key={m}
            type="button"
            title={title ? `Log ${formatDuration(m)} of ${title}` : undefined}
            aria-label={`Log ${formatDuration(m)} on ${title ?? sandbox.name}`}
            onPointerEnter={(e) => e.pointerType !== "touch" && onPoint(m)}
            onClick={() => submit(m, title)}
            className="tabular h-8 rounded-full bg-background/70 px-2.5 text-[13px] text-foreground transition-[background-color,scale] outline-none hover:bg-background focus-visible:ring-[3px] focus-visible:ring-ring active:scale-95"
          >
            +{formatDuration(m)}
          </button>
        ))}
      <Button asChild size="sm" className="rounded-full">
        <Link href={`/dashboard/sandbox/${sandbox.id}`} aria-label={`Open ${sandbox.name}`}>
          <OpenLabel />
        </Link>
      </Button>
    </motion.div>
  );
}

/** Must render inside the <Link> to read its pending state. */
function OpenLabel() {
  const { pending } = useLinkStatus();
  return pending ? <Loader2 className="animate-spin" aria-label="Opening" /> : "Open";
}
