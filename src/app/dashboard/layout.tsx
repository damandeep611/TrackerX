import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { getSettings } from "@/actions/settingsActions";
import { AppLook } from "@/components/dashboard/AppLook";
import Sidebar from "@/components/dashboard/sidebar/Sidebar";
import DashboardProviders from "@/components/dashboard/DashboardProviders";
import { getQueryClient } from "@/lib/query-client";
import { queryKeys } from "@/lib/query-keys";
import { getCurrentUser } from "@/lib/require-user";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  // Settings decide what the sidebar and Today show, so they come with the first paint. Pages do the auth redirect.
  const queryClient = getQueryClient();
  if (await getCurrentUser()) {
    await queryClient.prefetchQuery({ queryKey: queryKeys.settings(), queryFn: () => getSettings() });
  }

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <DashboardProviders>
        <AppLook />
        <div className="flex h-dvh bg-background text-foreground">
          <Sidebar />
          <main className="min-w-0 flex-1 overflow-y-auto max-md:mt-14">{children}</main>
        </div>
      </DashboardProviders>
    </HydrationBoundary>
  );
}
