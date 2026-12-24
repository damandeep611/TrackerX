"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { AlertCircle, ListTodo } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, Well } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { RollingText } from "@/components/ui/metric";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useSkillSessions } from "@/hooks/useSkillPage";
import { formatDuration } from "@/lib/duration";
import { ease } from "@/lib/motion";
import { formatShortDate } from "@/lib/tracker";
import type { SkillSession, SkillTask, TaskStatus } from "@/types/skillDashboardTypes";
import { QuickAddTask } from "./QuickAddTask";
import { TaskList } from "./TaskList";

type WorkTab = TaskStatus | "sessions";

const STATUS_TABS: { id: TaskStatus; label: string }[] = [
  { id: "in_progress", label: "Doing" },
  { id: "todo", label: "To do" },
  { id: "done", label: "Done" },
];

const TAB_ORDER: WorkTab[] = ["in_progress", "todo", "done", "sessions"];

/** Sessions shown at first, and added by "Show older sessions". */
const SESSIONS_PAGE = 20;

/**
 * The skill's work in one card: pill tabs Doing / To do / Done (the task lists)
 * and Sessions (every time entry, newest first), the add row at the foot. The
 * pill slides to the open tab and its list comes in from that side.
 */
export function SkillWorkTabs({
  skillId,
  tasks,
  tasksState,
}: {
  skillId: string;
  tasks: SkillTask[];
  tasksState: { pending: boolean; error: boolean; retry: () => void };
}) {
  const [tab, setTab] = useState<WorkTab | null>(null);
  /** Where the next list comes in from; 0 = no move, for the first one. */
  const [from, setFrom] = useState(0);
  // Until a tab is picked: Doing if anything is in progress, else To do.
  const active: WorkTab = tab ?? (tasks.some((t) => t.status === "in_progress") ? "in_progress" : "todo");
  const sessionsQuery = useSkillSessions(skillId, active === "sessions");
  const sessions = sessionsQuery.data;

  const open = (next: WorkTab) => {
    setFrom(TAB_ORDER.indexOf(next) > TAB_ORDER.indexOf(active) ? 18 : -18);
    setTab(next);
  };
  const slideIn = (content: ReactNode) => (
    <motion.div
      initial={from === 0 ? false : { opacity: 0, x: from }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.26, ease: ease.out }}
    >
      {content}
    </motion.div>
  );

  const of = (s: TaskStatus) => tasks.filter((t) => t.status === s);
  const minutesOf = (s: TaskStatus) => of(s).reduce((a, t) => a + t.minutes, 0);
  const hint =
    active === "sessions"
      ? sessions && sessions.count > 0
        ? `${sessions.count} sessions, average ${formatDuration(Math.round(sessions.minutes / sessions.count))}`
        : null
      : minutesOf(active) > 0
        ? `${formatDuration(minutesOf(active))} logged`
        : null;

  const body = (content: ReactNode) =>
    tasksState.error ? (
      <LoadError what="tasks" onRetry={tasksState.retry} />
    ) : tasksState.pending ? (
      <Skeleton className="h-48 rounded-xl" />
    ) : tasks.length === 0 ? (
      <EmptyState
        compact
        icon={<ListTodo />}
        title="No tasks yet"
        description="Add what you're working on below, then log time on it as you go."
        className="border-none bg-transparent"
      />
    ) : (
      content
    );

  return (
    <Card>
      <Tabs value={active} onValueChange={(v) => open(v as WorkTab)} className="gap-1.5">
        <div className="flex flex-wrap items-center gap-2 px-1 pt-1">
          <TabsList glide aria-label="Tasks and sessions">
            {STATUS_TABS.map((t) => (
              <TabsTrigger key={t.id} value={t.id}>
                {t.label}
                <RollingText value={String(of(t.id).length)} className="tabular font-normal text-muted-foreground" />
              </TabsTrigger>
            ))}
            <TabsTrigger value="sessions">
              Sessions
              {sessions && (
                <RollingText value={String(sessions.count)} className="tabular font-normal text-muted-foreground" />
              )}
            </TabsTrigger>
          </TabsList>
          {hint && <span className="ml-auto pr-2 text-xs text-subtle-foreground">{hint}</span>}
        </div>

        {STATUS_TABS.map((t) => (
          <TabsContent key={t.id} value={t.id}>
            <Well className="p-1.5">{slideIn(body(<TaskList skillId={skillId} tasks={tasks} status={t.id} />))}</Well>
          </TabsContent>
        ))}
        <TabsContent value="sessions">
          <Well className="p-1.5">
            {slideIn(
              sessionsQuery.isError ? (
                <LoadError what="sessions" onRetry={() => sessionsQuery.refetch()} />
              ) : !sessions ? (
                <Skeleton className="h-48 rounded-xl" />
              ) : (
                <SessionList sessions={sessions.sessions} count={sessions.count} />
              )
            )}
          </Well>
        </TabsContent>
      </Tabs>

      <QuickAddTask
        skillId={skillId}
        className="border-transparent bg-transparent shadow-none focus-within:border-border"
      />
    </Card>
  );
}

function SessionList({
  sessions,
  count,
}: {
  sessions: SkillSession[];
  count: number;
}) {
  const [shown, setShown] = useState(SESSIONS_PAGE);
  if (sessions.length === 0) {
    return <p className="px-3 py-6 text-center text-sm text-muted-foreground">No time logged yet. Log time on a task here, or link a task on Today to this skill.</p>;
  }
  return (
    <div>
      <ul className="divide-y divide-border/60">
        {sessions.slice(0, shown).map((s) => (
          <li key={s.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-2.5 py-2.5">
            <div className="min-w-0">
              <p className="truncate text-sm text-foreground">{s.taskTitle}</p>
              <p className="mt-0.5 text-xs text-subtle-foreground">
                {formatShortDate(s.date)}
                {s.source === "today" && (
                  <>
                    {" · "}
                    <Link
                      href={`/dashboard/tracker?date=${s.date}`}
                      className="rounded-sm outline-none hover:text-foreground hover:underline focus-visible:ring-[3px] focus-visible:ring-ring"
                    >
                      from your day plan
                    </Link>
                  </>
                )}
              </p>
            </div>
            <span className="tabular text-sm text-foreground">{formatDuration(s.minutes)}</span>
          </li>
        ))}
      </ul>
      <div className="px-2.5 py-2 text-xs text-subtle-foreground">
        {shown < sessions.length ? (
          <Button variant="ghost" size="sm" className="-ml-2 text-muted-foreground" onClick={() => setShown((n) => n + SESSIONS_PAGE)}>
            Show older sessions
          </Button>
        ) : count > sessions.length ? (
          `The latest ${sessions.length} of ${count} sessions.`
        ) : null}
      </div>
    </div>
  );
}

function LoadError({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <EmptyState
      compact
      icon={<AlertCircle />}
      title={`Couldn't load ${what}`}
      className="border-none bg-transparent"
      action={
        <Button variant="outline" size="sm" onClick={onRetry}>
          Try again
        </Button>
      }
    />
  );
}
