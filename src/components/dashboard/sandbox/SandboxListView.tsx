"use client";

import { useEffect, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { AlertCircle, Box, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { RollingText } from "@/components/ui/metric";
import { PageHeader, PageShell } from "@/components/ui/page";
import { Skeleton } from "@/components/ui/skeleton";
import { useSandboxes, useSandboxRulers } from "@/hooks/useSandbox";
import { formatDuration } from "@/lib/duration";
import { daysBetween } from "@/lib/insights";
import { duration, ease } from "@/lib/motion";
import type { SandboxSummary } from "@/types/sandbox";
import { CreateSandboxDialog } from "./SandboxDialogs";
import { SandboxLine, SandboxRow } from "./SandboxRow";

/** No session for this many days: the sandbox shrinks to a line under "Quiet". */
const QUIET_DAYS = 14;

/** Seconds between two rows starting to draw. */
const ROW_STEP = 0.08;

type Group = "active" | "quiet" | "finished";

function groupOf(s: SandboxSummary, today: string): Group {
  if (s.totalMinutes >= s.targetHours * 60) return "finished";
  // A new sandbox with no sessions counts from the day it was made.
  return daysBetween(s.lastLogged ?? s.createdAt.slice(0, 10), today) >= QUIET_DAYS ? "quiet" : "active";
}

/** /dashboard/sandbox: every deep-work project as a row with its session ruler; quiet and finished ones fold to a line. */
export default function SandboxListView() {
  const { data, isPending, isError, refetch } = useSandboxes();
  const rulers = useSandboxRulers().data;
  const [creating, setCreating] = useState(false);
  // The one row with its log amounts open.
  const [loggingId, setLoggingId] = useState<string | null>(null);

  const list = data?.sandboxes ?? [];
  const week = list.reduce((a, s) => a + s.minutes7d, 0);
  const worked = list.filter((s) => s.minutes7d > 0).length;
  const groups: Record<Group, SandboxSummary[]> = { active: [], quiet: [], finished: [] };
  for (const s of list) groups[groupOf(s, data!.today)].push(s);

  // A click elsewhere closes the amounts.
  useEffect(() => {
    if (!loggingId) return;
    const close = (e: PointerEvent) => {
      if (!(e.target as HTMLElement).closest("[data-quick-log]")) setLoggingId(null);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [loggingId]);

  const rowProps = (s: SandboxSummary, order: number) => ({
    sandbox: s,
    ruler: rulers?.[s.id],
    today: data!.today,
    delay: 0.1 + Math.min(order, 10) * ROW_STEP,
    logging: loggingId === s.id,
    onLogging: (open: boolean) => setLoggingId(open ? s.id : null),
  });

  return (
    <PageShell className="tone-green">
      <PageHeader
        title="Sandboxes"
        description={
          list.length === 0 ? (
            "Open-ended deep-work projects with an hour target and a milestone every 20h."
          ) : week > 0 ? (
            <>
              <RollingText value={formatDuration(week)} className="tabular text-foreground" /> in the last 7 days, across{" "}
              {worked} of {list.length} {list.length === 1 ? "project" : "projects"}
            </>
          ) : (
            `${list.length} ${list.length === 1 ? "project" : "projects"}, nothing logged in the last 7 days`
          )
        }
        actions={
          <Button variant="brand" onClick={() => setCreating(true)}>
            <Plus />
            New sandbox
          </Button>
        }
      />

      {isError ? (
        <EmptyState
          compact
          icon={<AlertCircle />}
          title="Couldn't load your sandboxes"
          action={
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              Try again
            </Button>
          }
        />
      ) : isPending ? (
        <Skeleton className="h-96 rounded-2xl" />
      ) : list.length === 0 ? (
        <EmptyState
          icon={<Box />}
          title="No sandboxes yet"
          description="Start a project you want to sink real hours into, set a target, and log sessions as you go."
          action={
            <Button variant="brand" onClick={() => setCreating(true)}>
              <Plus />
              Create your first sandbox
            </Button>
          }
        />
      ) : (
        <div className="space-y-6">
          {groups.active.length > 0 && (
            <Rows label="Active">
              {groups.active.map((s, i) => (
                <Fold key={s.id} delay={i * ROW_STEP}>
                  <SandboxRow {...rowProps(s, i)} />
                </Fold>
              ))}
            </Rows>
          )}
          {groups.quiet.length > 0 && (
            <Rows label="Quiet" heading="Quiet for two weeks or more">
              {groups.quiet.map((s, i) => (
                <Fold key={s.id} delay={(groups.active.length + i) * ROW_STEP}>
                  <SandboxLine {...rowProps(s, groups.active.length + i)} />
                </Fold>
              ))}
            </Rows>
          )}
          {groups.finished.length > 0 && (
            <Rows label="Finished" heading="Finished">
              {groups.finished.map((s, i) => (
                <Fold key={s.id} delay={(groups.active.length + groups.quiet.length + i) * ROW_STEP}>
                  <SandboxLine {...rowProps(s, groups.active.length + groups.quiet.length + i)} finished />
                </Fold>
              ))}
            </Rows>
          )}
        </div>
      )}

      <CreateSandboxDialog open={creating} onOpenChange={setCreating} />
    </PageShell>
  );
}

function Rows({ label, heading, children }: { label: string; heading?: string; children: ReactNode }) {
  return (
    <section aria-label={label}>
      {heading && <h2 className="mb-2 text-[13px] font-medium text-muted-foreground">{heading}</h2>}
      <Card className="gap-0 overflow-hidden p-0">
        <ul className="divide-y divide-border">
          <AnimatePresence>{children}</AnimatePresence>
        </ul>
      </Card>
    </section>
  );
}

/** A row rises in when the page opens and folds away when its sandbox leaves the group. */
function Fold({ delay, children }: { delay: number; children: ReactNode }) {
  return (
    <motion.li
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0, transition: { duration: duration.slow, ease: ease.out, delay: Math.min(delay, 0.8) } }}
      exit={{ opacity: 0, height: 0, overflow: "hidden", transition: { duration: duration.base, ease: ease.out } }}
    >
      {children}
    </motion.li>
  );
}
