"use client";

import { useSettings } from "@/hooks/useSettings";

/**
 * Tells `globals.css` which color and fill the user picked. The CSS reads it
 * from the page root (`:root:has(…)`), so dialogs, menus and toasts, which
 * render outside the dashboard, follow too. Settings come with the first
 * paint, so there is no flash.
 */
export function AppLook() {
  const { accent, fillStyle } = useSettings();
  return <span hidden data-app-accent={accent} data-app-fill={fillStyle} />;
}
