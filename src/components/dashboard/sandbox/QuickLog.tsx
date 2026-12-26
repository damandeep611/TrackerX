"use client";

import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { undoToast } from "@/components/ui/undo-toast";
import { sessionNow, useLogSandboxTime } from "@/hooks/useSandbox";
import { errorText } from "@/lib/action-result";
import { formatDuration } from "@/lib/duration";
import { cn } from "@/lib/utils";
import { MAX_ENTRY_MINUTES } from "@/types/skillDashboardTypes";

/** One-tap amounts (owner decision: no timer, log after the fact). */
export const QUICK_MINUTES = [25, 50, 60, 120];

/** Log `minutes` ending now, then offer Undo. Shared by the list's chips and the detail page's log line. */
export function useQuickLog(sandboxId: string, sandboxName: string) {
  const { log, remove } = useLogSandboxTime(sandboxId);
  return {
    pending: log.isPending,
    submit(minutes: number, title?: string | null) {
      if (minutes > MAX_ENTRY_MINUTES) return;
      log.mutate(sessionNow(minutes, title), {
        onSuccess: (entry) =>
          undoToast(`Logged ${formatDuration(minutes)} on “${truncate(sandboxName)}”`, () =>
            remove.mutate(entry, { onError: (e) => toast.error(errorText(e, "Couldn't undo that session")) })
          ),
        onError: (e) => toast.error(e.message || "Couldn't log the session"),
      });
    },
  };
}

/** One-tap amounts, shown by the + on a sandbox's row. */
export function QuickLogChips({
  sandboxId,
  sandboxName,
  onLogged,
  className,
}: {
  sandboxId: string;
  sandboxName: string;
  /** Right after a tap (the time is added straight away). */
  onLogged?: () => void;
  className?: string;
}) {
  const { submit } = useQuickLog(sandboxId, sandboxName);
  return (
    <div className={cn("flex items-center gap-1", className)}>
      {QUICK_MINUTES.map((m) => (
        <Button
          key={m}
          size="xs"
          variant="secondary"
          className="tabular rounded-full px-2.5 active:scale-95"
          onClick={() => {
            submit(m);
            onLogged?.();
          }}
          aria-label={`Log ${formatDuration(m)} on ${sandboxName}`}
        >
          +{formatDuration(m)}
        </Button>
      ))}
    </div>
  );
}

const truncate = (s: string, n = 32) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
