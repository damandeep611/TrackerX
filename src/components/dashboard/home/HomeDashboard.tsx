"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, CalendarPlus, Plus, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader, PageShell } from "@/components/ui/page";
import { Skeleton } from "@/components/ui/skeleton";
import { AddSkillDialog } from "@/components/dashboard/skillcardComponents/add-skill-dialog";
import { useDashboardInsights } from "@/hooks/useDashboardAnalytics";
import { useSkillCards } from "@/hooks/useSkills";
import { useTrackerHistory } from "@/hooks/useTracker";
import { buildTakeaway } from "@/lib/insights";
import type { TrackerDaySummary } from "@/types/tracker";
import { ActivityHeatmap } from "./ActivityHeatmap";
import { HoursPerDayCard } from "./HoursPerDayCard";
import { SkillsSection } from "./SkillsSection";
import { TrackerKpis } from "./TrackerKpis";

export default function HomeDashboard({ firstName, today }: { firstName?: string; today: string }) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const skillsQuery = useSkillCards();
  const insightsQuery = useDashboardInsights();
  const historyQuery = useTrackerHistory();
  const skills = skillsQuery.data ?? [];
  const insights = insightsQuery.data;
  const history = historyQuery.data;
  const byDate = useMemo(() => new Map((history ?? []).map((d) => [d.date, d])), [history]);
  const openDay = (date: string) =>
    router.push(date === today ? "/dashboard/tracker" : `/dashboard/tracker?date=${date}`);

  const categories = [...new Set(skills.map((s) => s.category))];
  const eyebrow = insights
    ? new Date(`${insights.today}T00:00:00Z`).toLocaleDateString("en-US", {
        weekday: "long",
        month: "long",
        day: "numeric",
        timeZone: "UTC",
      })
    : undefined;

  return (
    <PageShell>
      <PageHeader
        eyebrow={eyebrow}
        title={firstName ? `Welcome back, ${firstName}` : "Welcome back"}
        description={insights ? buildTakeaway(insights) : "Your skills at a glance."}
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/dashboard/tracker">
                <Sun />
                Open Today
              </Link>
            </Button>
            <Button variant="brand" onClick={() => setAdding(true)}>
              <Plus />
              New skill
            </Button>
          </>
        }
      />

      {/* Tracker numbers: the daily plan is where time is entered. */}
      {historyQuery.isError ? (
        <EmptyState
          compact
          icon={<AlertCircle />}
          title="Couldn't load your days"
          action={
            <Button variant="outline" size="sm" onClick={() => historyQuery.refetch()}>
              Try again
            </Button>
          }
        />
      ) : !history ? (
        <InsightsSkeleton />
      ) : history.length === 0 ? (
        <EmptyState
          compact
          icon={<CalendarPlus />}
          title="Plan your first day"
          description="Your hours, streaks and the 3-month heatmap fill in from the days you plan in Today."
          action={
            <Button asChild variant="outline" size="sm">
              <Link href="/dashboard/tracker">Open Today</Link>
            </Button>
          }
        />
      ) : (
        <>
          <TrackerKpis byDate={byDate} today={today} />
          <DaysRow byDate={byDate} today={today} onOpenDay={openDay} />
        </>
      )}

      {skillsQuery.isError ? (
        <EmptyState
          compact
          icon={<AlertCircle />}
          title="Couldn't load your skills"
          action={
            <Button variant="outline" size="sm" onClick={() => skillsQuery.refetch()}>
              Try again
            </Button>
          }
        />
      ) : skillsQuery.isPending ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-52 rounded-2xl" />
          ))}
        </div>
      ) : (
        <SkillsSection skills={skills} insights={insights} onAddSkill={() => setAdding(true)} />
      )}

      <AddSkillDialog open={adding} onOpenChange={setAdding} categories={categories} />
    </PageShell>
  );
}

/** The two day charts. Pointing at a day in one lights it in the other. */
function DaysRow({
  byDate,
  today,
  onOpenDay,
}: {
  byDate: Map<string, TrackerDaySummary>;
  today: string;
  onOpenDay: (date: string) => void;
}) {
  const [pointed, setPointed] = useState<string | null>(null);
  const shared = { byDate, today, pointed, onPoint: setPointed };
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
      <HoursPerDayCard {...shared} className="lg:col-span-3" />
      <ActivityHeatmap {...shared} onOpenDay={onOpenDay} className="lg:col-span-2" />
    </div>
  );
}

function InsightsSkeleton() {
  return (
    <>
      <div className="grid grid-cols-1 gap-3 pt-7 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-36 rounded-2xl" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <Skeleton className="h-80 rounded-2xl lg:col-span-3" />
        <Skeleton className="h-80 rounded-2xl lg:col-span-2" />
      </div>
    </>
  );
}
