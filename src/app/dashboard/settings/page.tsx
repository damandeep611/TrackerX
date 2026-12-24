import { SettingsPage } from "@/components/dashboard/settings/SettingsView";
import { requirePageUser } from "@/lib/require-user";

export const metadata = { title: "Settings" };

/** The settings themselves are prefetched by the dashboard layout. */
export default async function SettingsRoute() {
  await requirePageUser("/dashboard/settings");
  return <SettingsPage />;
}
