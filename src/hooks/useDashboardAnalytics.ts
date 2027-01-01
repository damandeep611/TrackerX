"use client";

import { useQuery } from "@tanstack/react-query";
import { getDashboardInsights } from "@/actions/dashboardInsightsAction";
import { queryKeys } from "@/lib/query-keys";

/** Each skill's time per day, last day and pace (Overview). */
export function useDashboardInsights() {
  return useQuery({
    queryKey: queryKeys.dashboard.insights(),
    queryFn: () => getDashboardInsights(),
  });
}
