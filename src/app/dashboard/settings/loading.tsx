import { PageHeader, PageShell } from "@/components/ui/page";
import { Skeleton } from "@/components/ui/skeleton";

export default function SettingsLoading() {
  return (
    <PageShell className="@container" aria-busy="true" aria-label="Loading settings">
      <PageHeader title="Settings" description="Changes save as you make them." />
      <div className="grid items-start gap-10 @3xl:grid-cols-[11.5rem_minmax(0,47rem)]">
        <Skeleton className="h-36 rounded-xl @max-3xl:hidden" />
        <div className="space-y-10">
          <Skeleton className="h-64 rounded-2xl" />
          <Skeleton className="h-60 rounded-2xl" />
          <Skeleton className="h-52 rounded-2xl" />
        </div>
      </div>
    </PageShell>
  );
}
