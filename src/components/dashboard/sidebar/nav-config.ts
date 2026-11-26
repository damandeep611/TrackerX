import { CalendarCheck, History, House, Terminal, type LucideIcon } from "lucide-react";

export type NavKey = "today" | "overview" | "history" | "sandboxes";

export interface NavItem {
  key: NavKey;
  title: string;
  href: string;
  icon: LucideIcon;
}

/** Today first: the tracker is where the day starts. */
export const mainNav: NavItem[] = [
  { key: "today", title: "Today", href: "/dashboard/tracker", icon: CalendarCheck },
  { key: "overview", title: "Overview", href: "/dashboard", icon: House },
  { key: "history", title: "History", href: "/dashboard/tracker?tab=history", icon: History },
  { key: "sandboxes", title: "Sandboxes", href: "/dashboard/sandbox", icon: Terminal },
];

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
      return pathname === "/dashboard/sandbox" || pathname.startsWith("/dashboard/sandbox/");
  }
}
