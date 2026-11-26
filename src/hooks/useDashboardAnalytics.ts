"use client";

import { useQuery } from "@tanstack/react-query";
import { getDashboardInsights } from "@/actions/dashboardInsightsAction";
import { queryKeys } from "@/lib/query-keys";

/** Streak, consistency, week-over-week and per-skill activity (home dashboard). */
export function useDashboardInsights() {
  return useQuery({
    queryKey: queryKeys.dashboard.insights(),
    queryFn: () => getDashboardInsights(),
  });
}
