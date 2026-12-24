import { Skeleton } from "@/components/ui/skeleton";

// Shown the moment a sandbox is clicked. Shaped like the page: one header line,
// the progress card with its log line, then the calendar beside the sessions.
export default function SandboxLoading() {
  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 px-4 py-6 sm:px-6" aria-busy="true" aria-label="Loading sandbox">
      <div className="flex h-9 items-center justify-between gap-4">
        <Skeleton className="h-7 w-52" />
        <Skeleton className="h-9 w-52 rounded-full" />
      </div>
      <Skeleton className="h-72 rounded-2xl" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-96 rounded-2xl" />
        <Skeleton className="h-96 rounded-2xl" />
      </div>
    </div>
  );
}
