"use client";

import { useState } from "react";
import { flushSync } from "react-dom";
import { ArrowRight, History, Trash2 } from "lucide-react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardFooter, CardHeader, CardTitle, Well } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { useLogSandboxTime } from "@/hooks/useSandbox";
import { formatDuration } from "@/lib/duration";
import { daysBetween, formatDay, formatHours } from "@/lib/insights";
import type { SandboxLog } from "@/types/sandbox";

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

/** Delete with a confirm dialog; shared by both tabs. */
function useDeleteSession(sandboxId: string, today: string) {
  const { remove } = useLogSandboxTime(sandboxId);
  const [confirm, setConfirm] = useState<SandboxLog | null>(null);

  const onDelete = () => {
    if (!confirm) return;
    remove.mutate(confirm, {
      onSuccess: () => toast.success("Session deleted"),
      onError: (e) => toast.error(e.message || "Couldn't delete the session"),
    });
    setConfirm(null);
  };

  const dialog = (
    <Dialog open={confirm !== null} onOpenChange={(o) => !o && setConfirm(null)}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Delete this session?</DialogTitle>
          <DialogDescription>
            {confirm && (
              <>
                {formatDuration(confirm.minutes)}
                {confirm.title ? ` of “${confirm.title}”` : ""} on {dayLabel(confirm.date, today).toLowerCase()}{" "}
                is removed from the total.
              </>
            )}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => setConfirm(null)}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={onDelete}>
            Delete session
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );

  return { ask: setConfirm, dialog };
}

function DayList({
  days,
  today,
  onDelete,
  hideHeading = false,
}: {
  days: DayGroup[];
  today: string;
  onDelete: (log: SandboxLog) => void;
  /** One day under a card title that already names it. */
  hideHeading?: boolean;
}) {
  return (
    <div className="divide-y divide-border/60">
      {days.map((d) => (
        <section key={d.date} aria-label={dayLabel(d.date, today)} className="py-1.5 first:pt-0 last:pb-0">
          {!hideHeading && (
            <h3 className="flex items-center justify-between px-2.5 pt-1.5 pb-1 text-xs font-medium text-muted-foreground">
              {dayLabel(d.date, today)}
              <span className="tabular font-normal">{formatHours(d.minutes)}</span>
            </h3>
          )}
          <ul>
            {d.logs.map((log) => (
              <li
                key={log.id}
                className="group flex min-h-10 items-center gap-3 rounded-lg px-2.5 py-1.5 hover:bg-surface-3"
              >
                <span className="min-w-0 flex-1 truncate text-sm">
                  {log.title ?? <span className="text-subtle-foreground">Untitled session</span>}
                </span>
                <span className="tabular shrink-0 text-sm text-muted-foreground">
                  {formatDuration(log.minutes)}
                </span>
                <Button
                  size="icon-xs"
                  variant="destructive-ghost"
                  className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                  disabled={log.id.startsWith("temp-")}
                  onClick={() => onDelete(log)}
                  aria-label={`Delete session ${log.title ?? ""} (${formatDuration(log.minutes)})`}
                >
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Overview tab: the sessions of the day picked on the calendar, with a link to History. */
export function DaySessions({
  sandboxId,
  logs,
  date,
  today,
  onSeeAll,
}: {
  sandboxId: string;
  logs: SandboxLog[];
  /** The picked day; null before anything is logged. */
  date: string | null;
  today: string;
  onSeeAll: () => void;
}) {
  const { ask, dialog } = useDeleteSession(sandboxId, today);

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

  const day = logs.filter((l) => l.date === date);
  const minutes = day.reduce((s, l) => s + l.minutes, 0);
  const title = new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", {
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
          {day.length === 0 ? (
            <p className="px-2.5 py-3 text-sm text-muted-foreground">Nothing logged on this day.</p>
          ) : (
            <DayList days={[{ date, logs: day, minutes }]} today={today} onDelete={ask} hideHeading />
          )}
        </Well>
      </Card>
      {dialog}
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
  const { ask, dialog } = useDeleteSession(sandboxId, today);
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
                <DayList days={m.days} today={today} onDelete={ask} />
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
                      className="block h-full rounded-full bg-brand"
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
      {dialog}
    </div>
  );
}
