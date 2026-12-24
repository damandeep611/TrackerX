import { CalendarCheck, History, House, Settings, Terminal, type LucideIcon } from "lucide-react";

export type NavKey = "today" | "overview" | "history" | "sandboxes" | "settings";

export interface NavItem {
  key: NavKey;
  title: string;
  href: string;
  icon: LucideIcon;
  /** The icon's small move while its row is pointed at. */
  hover: string;
}

/** Today first: the tracker is where the day starts. */
export const mainNav: NavItem[] = [
  { key: "today", title: "Today", href: "/dashboard/tracker", icon: CalendarCheck, hover: "group-hover:scale-110" },
  { key: "overview", title: "Overview", href: "/dashboard", icon: House, hover: "group-hover:-translate-y-0.5" },
  { key: "history", title: "History", href: "/dashboard/tracker?tab=history", icon: History, hover: "group-hover:-rotate-45" },
];

/** Foot of the Sandboxes list in the sidebar ("All 3 sandboxes"). */
export const sandboxesNav: NavItem = { key: "sandboxes", title: "Sandboxes", href: "/dashboard/sandbox", icon: Terminal, hover: "group-hover:translate-x-0.5" };

/** Sits at the bottom, above the account. */
export const settingsNav: NavItem = { key: "settings", title: "Settings", href: "/dashboard/settings", icon: Settings, hover: "group-hover:rotate-45" };

/** Which item is current. `tab` is the tracker's ?tab= (History lives on the tracker page). */
export function isNavActive(pathname: string | null, tab: string | null, key: NavKey) {
  if (!pathname) return false;
  switch (key) {
    case "today":
      return pathname === "/dashboard/tracker" && tab !== "history";
    case "history":
      return pathname === "/dashboard/tracker" && tab === "history";
    case "overview":
      return pathname === "/dashboard";
    case "sandboxes":
      return pathname === "/dashboard/sandbox";
    case "settings":
      return pathname === "/dashboard/settings";
  }
}
