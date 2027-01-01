import { OverviewSkeleton } from "@/components/dashboard/home/OverviewView";
import { Skeleton } from "@/components/ui/skeleton";

// Shown instantly while a dashboard page's server data loads. Matches the Overview.
export default function DashboardLoading() {
  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:py-8" aria-busy="true" aria-label="Loading">
      <div className="space-y-2">
        <Skeleton className="h-3 w-32" />
        <Skeleton className="h-7 w-64" />
        <Skeleton className="h-3.5 w-80 max-w-full" />
      </div>
      <OverviewSkeleton />
    </div>
  );
}
