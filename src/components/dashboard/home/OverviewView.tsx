"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { AlertCircle, CalendarPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import type { SkillListItem } from "@/hooks/useSkills";
import type { DashboardInsights } from "@/lib/insights";
import { recentDays } from "@/lib/overview";
import type { TrackerDaySummary } from "@/types/tracker";
import type { ChartProps } from "./DayRead";
import { DaysCard } from "./DaysCard";
import { MonthsCard } from "./MonthsCard";
import { SkillList } from "./SkillList";
import { WeekCard } from "./WeekCard";

/**
 * The Overview under its header: skills on the left, the trends beside them. Data in,
 * actions out. Pointing at a skill shows its hours in all three charts, pointing at a
 * day lights it in all three.
 */
export function OverviewView({
  today,
  skills,
  insights,
  history,
  failed,
  onRetry,
  onAddSkill,
  onOpenDay,
}: {
  today: string;
  /** Undefined while loading. */
  skills?: SkillListItem[];
  insights?: DashboardInsights;
  history?: TrackerDaySummary[];
  failed: { skills: boolean; history: boolean };
  onRetry: { skills: () => void; history: () => void };
  onAddSkill: () => void;
  onOpenDay: (date: string) => void;
}) {
  const [pointed, setPointed] = useState<string | null>(null);
  const [skillId, setSkillId] = useState<string | null>(null);
  const byDate = useMemo(() => new Map((history ?? []).map((d) => [d.date, d])), [history]);
  const recent = useMemo(() => recentDays(byDate, today), [byDate, today]);

  const lit = skills?.find((s) => s.id === skillId);
  const charts: ChartProps = {
    byDate,
    today,
    pointed,
    onPoint: setPointed,
    skill: lit ? { name: lit.skillName, color: lit.skillColor, days: insights?.skills[lit.id]?.days ?? {} } : null,
  };

  return (
    <div className="@container">
      <div className="grid items-start gap-4 @4xl:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] @5xl:grid-cols-[minmax(0,1fr)_minmax(0,27.5rem)]">
        <div className="@container grid min-w-0 gap-4">
          {skills && insights ? (
            <SkillList skills={skills} insights={insights} onPoint={setSkillId} onAddSkill={onAddSkill} />
          ) : failed.skills ? (
            <LoadError what="skills" onRetry={onRetry.skills} />
          ) : (
            <SkillsSkeleton />
          )}
          {history && history.length > 0 && <MonthsCard {...charts} recent={recent} onOpenDay={onOpenDay} />}
        </div>
        {/* Stays beside a long list of skills where the window is tall enough for both cards. */}
        <div className="grid min-w-0 gap-4 @2xl:grid-cols-2 @4xl:grid-cols-1 @4xl:[@media(min-height:45rem)]:sticky @4xl:[@media(min-height:45rem)]:top-4">
          {failed.history && !history ? (
            <LoadError what="days" onRetry={onRetry.history} />
          ) : !history ? (
            <TrendsSkeleton />
          ) : history.length === 0 ? (
            <EmptyState
              icon={<CalendarPlus />}
              title="Plan your first day"
              description="This week and your hours per day show up here once you log time on Today."
              action={
                <Button asChild variant="outline" size="sm">
                  <Link href="/dashboard/tracker">Open Today</Link>
                </Button>
              }
            />
          ) : (
            <>
              <WeekCard {...charts} />
              <DaysCard {...charts} average={recent.average} onOpenDay={onOpenDay} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function LoadError({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <EmptyState
      compact
      icon={<AlertCircle />}
      title={`Couldn't load your ${what}`}
      action={
        <Button variant="outline" size="sm" onClick={onRetry}>
          Try again
        </Button>
      }
    />
  );
}

function SkillsSkeleton() {
  return (
    <div className="grid gap-2.5">
      <Skeleton className="mb-0.5 h-9 w-24" />
      {Array.from({ length: 4 }, (_, i) => (
        <Skeleton key={i} className="h-28 rounded-2xl" />
      ))}
    </div>
  );
}

function TrendsSkeleton() {
  return (
    <>
      <Skeleton className="h-[21.5rem] rounded-2xl" />
      <Skeleton className="h-[19.5rem] rounded-2xl" />
    </>
  );
}

/** The whole page's shape, for the route's loading screen. */
export function OverviewSkeleton() {
  return (
    <div className="@container">
      <div className="grid items-start gap-4 @4xl:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] @5xl:grid-cols-[minmax(0,1fr)_minmax(0,27.5rem)]">
        <SkillsSkeleton />
        <div className="grid min-w-0 gap-4 @2xl:grid-cols-2 @4xl:grid-cols-1">
          <TrendsSkeleton />
        </div>
      </div>
    </div>
  );
}
