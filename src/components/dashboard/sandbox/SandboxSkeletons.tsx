import { Skeleton } from "@/components/ui/skeleton";

/** The shelf: one wide column, then narrow ones. */
export function ShelfSkeleton() {
  return (
    <div className="@container h-full" aria-busy="true" aria-label="Loading sandboxes">
      <div className="flex gap-2.5 p-4 @max-3xl:flex-col sm:p-6 @3xl:h-full @3xl:min-h-[32rem]">
        <Skeleton className="min-h-[30rem] rounded-[22px] @3xl:min-w-[26rem] @3xl:grow-[3.4]" />
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="min-h-20 rounded-[22px] @3xl:min-w-36 @3xl:grow" />
        ))}
      </div>
    </div>
  );
}

/** A sandbox: the log side beside its layers. */
export function SandboxSkeleton() {
  return (
    <div className="@container h-full" aria-busy="true" aria-label="Loading sandbox">
      <div className="grid h-full @4xl:grid-cols-[minmax(22rem,26.5rem)_minmax(0,1fr)]">
        <div className="flex flex-col justify-between gap-10 p-6 sm:px-7">
          <Skeleton className="h-9 w-48" />
          <div className="space-y-4">
            <Skeleton className="h-16 w-60" />
            <Skeleton className="h-5 w-52" />
            <Skeleton className="mt-8 h-12" />
            <Skeleton className="h-8 w-64 rounded-full" />
          </div>
          <Skeleton className="h-5" />
        </div>
        <Skeleton className="rounded-none @max-4xl:h-[36rem]" />
      </div>
    </div>
  );
}
