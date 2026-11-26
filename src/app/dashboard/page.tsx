import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import HomeDashboard from "@/components/dashboard/home/HomeDashboard";
import { getSkillCard } from "@/actions/skillCardAction";
import { getDashboardInsights } from "@/actions/dashboardInsightsAction";
import { getTrackerHistory } from "@/actions/trackerActions";
import { getQueryClient } from "@/lib/query-client";
import { getCurrentUser, requirePageUser } from "@/lib/require-user";
import { queryKeys } from "@/lib/query-keys";
import { getUserToday } from "@/lib/user-today";

export default async function DashboardPage() {
  // Must run outside prefetchQuery: it marks the route dynamic (headers()) and
  // fails fast when signed out. prefetchQuery would swallow both.
  await requirePageUser("/dashboard");
  const user = await getCurrentUser(); // cached: no second session lookup

  const queryClient = getQueryClient();

  // Prefetch in parallel so the client renders with data on first paint.
  await Promise.all([
    queryClient.prefetchQuery({ queryKey: queryKeys.skills.list(), queryFn: () => getSkillCard() }),
    queryClient.prefetchQuery({ queryKey: queryKeys.dashboard.insights(), queryFn: () => getDashboardInsights() }),
    queryClient.prefetchQuery({ queryKey: queryKeys.tracker.history(), queryFn: () => getTrackerHistory() }),
  ]);
  // The user's local date (tz cookie), same as the tracker page uses.
  const today = (await getUserToday()).toISOString().slice(0, 10);

  const firstName = user?.name?.trim().split(/\s+/)[0];

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <HomeDashboard firstName={firstName} today={today} />
    </HydrationBoundary>
  );
}
