import { Skeleton } from "@/components/ui/skeleton";

// Shown the moment a skill card is clicked (Link prefetches up to this boundary).
// Shaped like the skill page: header, forecast, tasks and time by tag.
export default function SkillLoading() {
  return (
    <div className="mx-auto w-full space-y-6 px-4 py-6 sm:px-6 lg:py-8" aria-busy="true" aria-label="Loading skill">
      <div className="flex items-end justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-7 w-64" />
          <Skeleton className="h-3.5 w-80 max-w-full" />
        </div>
        <Skeleton className="h-9 w-28 rounded-lg" />
      </div>
      <Skeleton className="h-96 rounded-2xl" />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Skeleton className="h-96 rounded-2xl" />
        <Skeleton className="h-56 rounded-2xl" />
      </div>
    </div>
  );
}
