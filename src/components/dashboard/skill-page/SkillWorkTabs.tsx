"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { AlertCircle } from "lucide-react";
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
import { cn } from "@/lib/utils";
import type { SkillSession, SkillTask } from "@/types/skillDashboardTypes";
import { QuickAddTask } from "./QuickAddTask";
import { TaskList } from "./TaskList";

type WorkTab = "tasks" | "sessions";

/** Sessions shown at first, and added by "Show older sessions". */
const SESSIONS_PAGE = 20;

/**
 * The skill's work in one card: every task in one list (`TaskList`), and Sessions
 * (every time entry, newest first) behind the second tab. The pill slides to the
 * open tab and its list comes in from that side.
 */
export function SkillWorkTabs({
  skillId,
  tasks,
  tasksState,
  tagColor,
}: {
  skillId: string;
  tasks: SkillTask[];
  tasksState: { pending: boolean; error: boolean; retry: () => void };
  tagColor: (tag: string) => string;
}) {
  const [tab, setTab] = useState<WorkTab>("tasks");
  /** Where the next list comes in from; 0 = no move, for the first one. */
  const [from, setFrom] = useState(0);
  const sessionsQuery = useSkillSessions(skillId, tab === "sessions");
  const sessions = sessionsQuery.data;

  const open = (next: WorkTab) => {
    setFrom(next === "sessions" ? 18 : -18);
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

  const hint =
    tab === "tasks"
      ? tasks.some((t) => t.minutes > 0) && "Point at a task to see its hours in the chart"
      : sessions && sessions.count > 0 && `Average ${formatDuration(Math.round(sessions.minutes / sessions.count))}`;

  return (
    <Card>
      <Tabs value={tab} onValueChange={(v) => open(v as WorkTab)} className="gap-1.5">
        <div className="flex flex-wrap items-center gap-2 px-1 pt-1">
          <TabsList glide aria-label="Tasks and sessions">
            <TabsTrigger value="tasks">
              Tasks
              <RollingText value={String(tasks.filter((t) => t.status !== "done").length)} className="tabular font-normal text-muted-foreground" />
            </TabsTrigger>
            <TabsTrigger value="sessions">
              Sessions
              {sessions && <RollingText value={String(sessions.count)} className="tabular font-normal text-muted-foreground" />}
            </TabsTrigger>
          </TabsList>
          {hint && <span className={cn("ml-auto pr-2 text-xs text-subtle-foreground", tab === "tasks" && "hidden [@media(hover:hover)]:sm:inline")}>{hint}</span>}
        </div>

        <TabsContent value="tasks">
          <Well className="p-1.5">
            {slideIn(
              tasksState.error ? (
                <LoadError what="tasks" onRetry={tasksState.retry} />
              ) : tasksState.pending ? (
                <Skeleton className="h-48 rounded-xl" />
              ) : (
                <TaskList skillId={skillId} tasks={tasks} tagColor={tagColor}>
                  <QuickAddTask
                    skillId={skillId}
                    className="border-transparent bg-transparent shadow-none focus-within:border-border"
                  />
                </TaskList>
              )
            )}
          </Well>
        </TabsContent>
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
