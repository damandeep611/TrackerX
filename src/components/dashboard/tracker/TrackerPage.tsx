"use client";

import { useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import {
  useBacklogActions,
  useTrackerActions,
  useTrackerBacklog,
  useTrackerDay,
  useTrackerHistory,
} from "@/hooks/useTracker";
import { useSkillCards } from "@/hooks/useSkills";
import type { SkillOption } from "@/types/tracker";
import { SkillOptionsProvider } from "./SkillLink";
import { TrackerSkeleton } from "./TrackerSkeleton";
import { TrackerView, type TrackerTab } from "./TrackerView";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * /dashboard/tracker on React Query. The open day and tab live in the URL
 * (`?date=`, `?tab=history`): changed here through history.replaceState (no
 * server re-render) and read back with useSearchParams, so the sidebar's
 * Today / History links work from anywhere, this page included.
 */
export function TrackerPage({
  today,
  focusAdd,
}: {
  today: string;
  /** Opened from the sidebar's "Add a task" (?add=1): focus the new-task field. */
  focusAdd?: boolean;
}) {
  const params = useSearchParams();
  const rawDate = params.get("date");
  // Any valid past date; the future (or junk) falls back to today. Same rule as the server page.
  const date =
    rawDate && DATE_RE.test(rawDate) && rawDate <= today && rawDate >= "2020-01-01" ? rawDate : today;
  const tab: TrackerTab = params.get("tab") === "history" ? "history" : "day";
  const dayQuery = useTrackerDay(date);
  const historyQuery = useTrackerHistory(tab === "history");
  const actions = useTrackerActions(date);
  const backlogQuery = useTrackerBacklog();
  const backlogActions = useBacklogActions(date);
  const { data: skillCards } = useSkillCards();
  const skills = useMemo<SkillOption[]>(
    () =>
      (skillCards ?? []).map((s) => ({
        id: s.id,
        name: s.skillName,
        slug: s.slug,
        category: s.category,
        color: s.skillColor,
        icon: s.icon,
        tags: s.tags,
      })),
    [skillCards]
  );

  const syncUrl = (nextDate: string, nextTab: TrackerTab) => {
    const params = new URLSearchParams();
    if (nextDate !== today) params.set("date", nextDate);
    if (nextTab === "history") params.set("tab", "history");
    // ?add=1 is one-shot; dropped on the first change.
    const qs = params.toString();
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
  };

  if (!dayQuery.data) {
    if (dayQuery.isError) {
      return (
        <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:py-8">
          <EmptyState
            icon={<AlertCircle />}
            title="Couldn't load this day"
            description="Check your connection and try again."
            action={
              <Button variant="outline" onClick={() => dayQuery.refetch()}>
                Try again
              </Button>
            }
          />
        </div>
      );
    }
    return <TrackerSkeleton />;
  }

  return (
    <SkillOptionsProvider skills={skills}>
      <TrackerView
        today={today}
        day={dayQuery.data.day}
        carryIn={dayQuery.data.carryIn}
        history={historyQuery.data ?? []}
        loading={dayQuery.isPlaceholderData}
        historyLoading={tab === "history" && !historyQuery.data}
        actions={actions}
        backlog={backlogQuery.data ?? []}
        backlogActions={backlogActions}
        autoFocusAdd={focusAdd}
        tab={tab}
        onTab={(t) => syncUrl(date, t)}
        onNavigate={(d) => syncUrl(d, tab)}
      />
    </SkillOptionsProvider>
  );
}
