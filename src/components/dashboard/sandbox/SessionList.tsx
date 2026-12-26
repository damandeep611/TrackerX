"use client";

import { useState } from "react";
import { flushSync } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, History, Trash2 } from "lucide-react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardFooter, CardHeader, CardTitle, Well } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { undoToast } from "@/components/ui/undo-toast";
import { useLogSandboxTime } from "@/hooks/useSandbox";
import { errorText } from "@/lib/action-result";
import { formatDuration } from "@/lib/duration";
import { daysBetween, formatDay, formatHours } from "@/lib/insights";
import { duration, ease } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { SandboxLog } from "@/types/sandbox";
import { at } from "./entrance";

/** Months shown on History at first, and added per "Show older". */
const MONTHS_PER_STEP = 3;
/** Matches LOG_LIMIT in sandboxActions. */
const LOG_CAP = 2000;

function dayLabel(date: string, today: string) {
  const d = daysBetween(date, today);
  if (d === 0) return "Today";
  if (d === 1) return "Yesterday";
  return formatDay(date, today);
}

function monthName(ym: string) {
  return new Date(`${ym}-01T00:00:00Z`).toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

type DayGroup = { date: string; logs: SandboxLog[]; minutes: number };
type MonthGroup = { month: string; days: DayGroup[]; minutes: number; count: number };

/** Logs are newest first, so consecutive runs make the groups. */
function groupByDay(logs: SandboxLog[]): DayGroup[] {
  const days: DayGroup[] = [];
  for (const log of logs) {
    const last = days.at(-1);
    if (last?.date === log.date) {
      last.logs.push(log);
      last.minutes += log.minutes;
    } else days.push({ date: log.date, logs: [log], minutes: log.minutes });
  }
  return days;
}

function groupByMonth(logs: SandboxLog[]): MonthGroup[] {
  const months: MonthGroup[] = [];
  for (const day of groupByDay(logs)) {
    const month = day.date.slice(0, 7);
    const last = months.at(-1);
    if (last?.month === month) {
      last.days.push(day);
      last.minutes += day.minutes;
      last.count += day.logs.length;
    } else months.push({ month, days: [day], minutes: day.minutes, count: day.logs.length });
  }
  return months;
}

/** Delete right away, with Undo; shared by both tabs. */
function useDeleteSession(sandboxId: string) {
  const { remove, restoreLog } = useLogSandboxTime(sandboxId);
  return (log: SandboxLog) =>
    remove.mutate(log, {
      onSuccess: () =>
        undoToast(
          `Deleted ${formatDuration(log.minutes)}${log.title ? ` of “${log.title.length > 32 ? `${log.title.slice(0, 31)}…` : log.title}”` : ""}`,
          () => restoreLog.mutate(log, { onError: (e) => toast.error(errorText(e, "Couldn't bring that session back")) })
        ),
      onError: (e) => toast.error(e.message || "Couldn't delete the session"),
    });
}

function DayList({
  days,
  today,
  onDelete,
  untitledDay,
  justLogged = false,
}: {
  days: DayGroup[];
  today: string;
  onDelete: (log: SandboxLog) => void;
  /** A day whose name is already the card's title. */
  untitledDay?: string;
  /** Highlights the newest session. */
  justLogged?: boolean;
}) {
  return (
    <div className="divide-y divide-border/60">
      {days.map((d) => (
        <section key={d.date} aria-label={dayLabel(d.date, today)} className="py-1.5 first:pt-0 last:pb-0">
          {d.date !== untitledDay && (
            <h3 className="flex items-center justify-between px-2.5 pt-1.5 pb-1 text-xs font-medium text-muted-foreground">
              {dayLabel(d.date, today)}
              <span className="tabular font-normal">{formatHours(d.minutes)}</span>
            </h3>
          )}
          <ul>
            <AnimatePresence initial={false}>
              {d.logs.map((log, i) => (
                <motion.li
                  key={log.key ?? log.id}
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: duration.base, ease: ease.out }}
                  className="overflow-hidden"
                >
                  <SessionRow log={log} onDelete={onDelete} highlight={justLogged && d === days[0] && i === 0} />
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </section>
      ))}
    </div>
  );
}

function SessionRow({ log, onDelete, highlight }: { log: SandboxLog; onDelete: (log: SandboxLog) => void; highlight: boolean }) {
  return (
    <div
      className={cn(
        "group flex min-h-10 items-center gap-2 rounded-lg px-2.5 py-1.5 transition-colors hover:bg-surface-3",
        highlight && "row-wash"
      )}
    >
      <span className="min-w-0 flex-1 truncate text-sm" title={log.title ?? undefined}>
        {log.title ?? <span className="text-subtle-foreground">Untitled session</span>}
      </span>
      {/* The time makes room for the button, which has no hover to wait for on touch screens. */}
      <span className="tabular shrink-0 text-sm text-muted-foreground transition-transform duration-200 ease-out pointer-fine:translate-x-9 pointer-fine:group-focus-within:translate-x-0 pointer-fine:group-hover:translate-x-0">
        {formatDuration(log.minutes)}
      </span>
      <Button
        size="icon-xs"
        variant="destructive-ghost"
        className="transition-opacity pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 pointer-fine:focus-visible:opacity-100 pointer-fine:disabled:opacity-0"
        disabled={log.id.startsWith("temp-")}
        onClick={() => onDelete(log)}
        aria-label={`Delete session ${log.title ?? ""} (${formatDuration(log.minutes)})`}
      >
        <Trash2 />
      </Button>
    </div>
  );
}

/** About how many sessions fill the card beside the calendar. */
const SESSIONS_SHOWN = 6;

/** Overview tab: the sessions of the day picked on the calendar, then the days before it, with a link to History. */
export function DaySessions({
  sandboxId,
  logs,
  date,
  today,
  onSeeAll,
  justLogged,
}: {
  sandboxId: string;
  logs: SandboxLog[];
  /** The picked day; null before anything is logged. */
  date: string | null;
  today: string;
  onSeeAll: () => void;
  /** Right after logging: highlights the new session. */
  justLogged: boolean;
}) {
  const onDelete = useDeleteSession(sandboxId);

  if (logs.length === 0 || !date) {
    return (
      <EmptyState
        compact
        icon={<History />}
        title="No sessions yet"
        description="Log a session after you finish a block of work."
      />
    );
  }

  const days: DayGroup[] = [];
  let shown = 0;
  for (const d of groupByDay(logs.filter((l) => l.date <= date))) {
    if (shown >= SESSIONS_SHOWN) break;
    days.push(d);
    shown += d.logs.length;
  }
  const minutes = days.find((d) => d.date === date)?.minutes ?? 0;
  const title =
    daysBetween(date, today) < 2
      ? dayLabel(date, today)
      : new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", {
          weekday: "long",
          day: "numeric",
          month: "long",
          timeZone: "UTC",
        });

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>
            {title}
            {minutes > 0 && <span className="tabular font-normal text-muted-foreground">{formatHours(minutes)}</span>}
          </CardTitle>
          <CardAction>
            <Button variant="ghost" size="sm" onClick={onSeeAll} className="text-brand hover:text-brand">
              All sessions <span className="tabular">{logs.length}</span>
              <ArrowRight />
            </Button>
          </CardAction>
        </CardHeader>
        <Well className="p-1.5">
          {/* A new day's list rises in as one. */}
          <div key={date} className="tint-in" style={at(0)}>
            <DayList days={days} today={today} onDelete={onDelete} untitledDay={date} justLogged={justLogged} />
          </div>
        </Well>
      </Card>
    </>
  );
}

/** History tab: every session, grouped by month, with a month index to jump around. */
export function SessionHistory({
  sandboxId,
  logs,
  today,
}: {
  sandboxId: string;
  logs: SandboxLog[];
  today: string;
}) {
  const onDelete = useDeleteSession(sandboxId);
  const [shown, setShown] = useState(MONTHS_PER_STEP);

  if (logs.length === 0) {
    return (
      <EmptyState
        compact
        icon={<History />}
        title="No sessions yet"
        description="Sessions you log will be listed here, grouped by month."
      />
    );
  }

  const months = groupByMonth(logs);
  const visible = months.slice(0, shown);
  const nextOlder = months[shown];
  const maxMonth = Math.max(...months.map((m) => m.minutes));

  // Render the month first if it's still hidden, then scroll to it.
  const jump = (index: number) => {
    if (index >= shown) flushSync(() => setShown(index + 1));
    document.getElementById(`month-${months[index].month}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_23rem]">
      <Card>
        <CardHeader>
          <CardTitle>
            All sessions <span className="tabular font-normal text-muted-foreground">{logs.length}</span>
          </CardTitle>
          <CardAction>
            <span className="text-xs text-muted-foreground">Newest first</span>
          </CardAction>
        </CardHeader>
        <div className="grid gap-3">
          {visible.map((m) => (
            <Well key={m.month} id={`month-${m.month}`} className="scroll-mt-6 p-1.5">
              <div className="flex items-baseline justify-between px-2.5 pt-1.5 pb-1">
                <h3 className="text-[13px] font-semibold text-foreground">{monthName(m.month)}</h3>
                <span className="tabular text-xs text-muted-foreground">
                  {formatHours(m.minutes)} · {m.count} {m.count === 1 ? "session" : "sessions"}
                </span>
              </div>
              <div className="border-t border-border/60 pt-1.5">
                <DayList days={m.days} today={today} onDelete={onDelete} />
              </div>
            </Well>
          ))}
        </div>
        {nextOlder && (
          <CardFooter className="justify-center">
            <Button variant="outline" size="sm" onClick={() => setShown((n) => n + MONTHS_PER_STEP)}>
              Show older ({monthName(nextOlder.month)})
            </Button>
          </CardFooter>
        )}
        {logs.length >= LOG_CAP && (
          <p className="pb-2 text-center text-xs text-subtle-foreground">
            Showing the latest {LOG_CAP} sessions.
          </p>
        )}
      </Card>

      {/* On phones the month index comes first, so it isn't buried under every session. */}
      <Card className="max-lg:order-first">
        <CardHeader>
          <CardTitle>By month</CardTitle>
        </CardHeader>
        <Well className="p-1.5">
          <ul>
            {months.map((m, i) => (
              <li key={m.month}>
                <button
                  type="button"
                  onClick={() => jump(i)}
                  className="grid w-full grid-cols-[7.5rem_minmax(0,1fr)_3.5rem] items-center gap-3 rounded-lg px-2.5 py-2 text-left text-[13px] outline-none hover:bg-surface-3 focus-visible:ring-[3px] focus-visible:ring-ring"
                >
                  <span className="truncate">{monthName(m.month)}</span>
                  <span className="h-1.5 overflow-hidden rounded-full bg-surface-3" aria-hidden>
                    <span
                      className="tone-bar block h-full rounded-full"
                      style={{ width: `${Math.max(4, (m.minutes / maxMonth) * 100)}%` }}
                    />
                  </span>
                  <span className="tabular text-right text-muted-foreground">{formatHours(m.minutes)}</span>
                </button>
              </li>
            ))}
          </ul>
        </Well>
        <CardFooter>
          <p className="text-xs text-muted-foreground">Click a month to jump to it.</p>
        </CardFooter>
      </Card>
    </div>
  );
}
