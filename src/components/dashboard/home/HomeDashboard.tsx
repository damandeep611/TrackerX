"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, Sun } from "lucide-react";
import { AddSkillDialog } from "@/components/dashboard/skillcardComponents/add-skill-dialog";
import { Button } from "@/components/ui/button";
import { PageHeader, PageShell } from "@/components/ui/page";
import { useDashboardInsights } from "@/hooks/useDashboardAnalytics";
import { useSkillCards } from "@/hooks/useSkills";
import { useTrackerHistory } from "@/hooks/useTracker";
import { OverviewView } from "./OverviewView";

export default function HomeDashboard({ firstName, today }: { firstName?: string; today: string }) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const skills = useSkillCards();
  const insights = useDashboardInsights();
  const history = useTrackerHistory();

  const categories = [...new Set((skills.data ?? []).map((s) => s.category))];
  const date = new Date(`${today}T00:00:00Z`).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });

  return (
    <PageShell>
      <PageHeader
        eyebrow={date}
        title={firstName ? `Welcome back, ${firstName}` : "Welcome back"}
        description={
          // Only where there's something to point with.
          skills.data?.length && history.data?.length ? (
            <span className="hidden [@media(hover:hover)]:inline">Point at a skill to see its hours in every chart.</span>
          ) : undefined
        }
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
      <OverviewView
        today={today}
        skills={skills.data}
        insights={insights.data}
        history={history.data}
        failed={{ skills: skills.isError || insights.isError, history: history.isError }}
        onRetry={{
          skills: () => {
            void skills.refetch();
            void insights.refetch();
          },
          history: () => void history.refetch(),
        }}
        onAddSkill={useCallback(() => setAdding(true), [])}
        onOpenDay={(day) => router.push(day === today ? "/dashboard/tracker" : `/dashboard/tracker?date=${day}`)}
      />
      <AddSkillDialog open={adding} onOpenChange={setAdding} categories={categories} />
    </PageShell>
  );
}
