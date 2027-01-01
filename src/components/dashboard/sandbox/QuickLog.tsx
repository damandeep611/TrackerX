"use client";

import { toast } from "react-hot-toast";
import { undoToast } from "@/components/ui/undo-toast";
import { sessionNow, useLogSandboxTime } from "@/hooks/useSandbox";
import { errorText } from "@/lib/action-result";
import { formatDuration } from "@/lib/duration";
import { daysBetween } from "@/lib/insights";
import type { SandboxLog } from "@/types/sandbox";
import { MAX_ENTRY_MINUTES } from "@/types/skillDashboardTypes";

/** One-tap amounts (owner decision: no timer, log after the fact). */
export const QUICK_MINUTES = [25, 50, 60, 120];

const quoted = (s: string, n = 32) => `“${s.length > n ? `${s.slice(0, n - 1)}…` : s}”`;

/** Log or delete a session right away, each with Undo. Shared by the shelf and a sandbox's page. */
export function useSessions(sandboxId: string, sandboxName: string) {
  const { log, remove, restoreLog } = useLogSandboxTime(sandboxId);
  return {
    /** `minutes` ending now. */
    submit(minutes: number, title?: string | null) {
      if (minutes > MAX_ENTRY_MINUTES) return;
      log.mutate(sessionNow(minutes, title), {
        onSuccess: (entry) =>
          undoToast(`Logged ${formatDuration(minutes)} on ${quoted(title || sandboxName)}`, () =>
            remove.mutate(entry, { onError: (e) => toast.error(errorText(e, "Couldn't undo that session")) })
          ),
        onError: (e) => toast.error(errorText(e, "Couldn't log the session")),
      });
    },
    remove(entry: SandboxLog) {
      remove.mutate(entry, {
        onSuccess: () =>
          undoToast(`Deleted ${formatDuration(entry.minutes)}${entry.title ? ` of ${quoted(entry.title)}` : ""}`, () =>
            restoreLog.mutate(entry, { onError: (e) => toast.error(errorText(e, "Couldn't bring that session back")) })
          ),
        onError: (e) => toast.error(errorText(e, "Couldn't delete the session")),
      });
    },
  };
}

/** "today", "3 days ago", "5 weeks ago". */
export function agoText(date: string, today: string): string {
  const d = daysBetween(date, today);
  if (d <= 0) return "today";
  if (d === 1) return "yesterday";
  if (d < 14) return `${d} days ago`;
  if (d < 60) return `${Math.round(d / 7)} weeks ago`;
  return `${Math.round(d / 30)} months ago`;
}
