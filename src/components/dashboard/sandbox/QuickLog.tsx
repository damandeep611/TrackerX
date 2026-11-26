"use client";

import { useState, type KeyboardEvent, type Ref } from "react";
import { AlertTriangle, Minus, Plus } from "lucide-react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { undoToast } from "@/components/ui/undo-toast";
import { sessionNow, useLogSandboxTime } from "@/hooks/useSandbox";
import { formatDuration, parseDuration } from "@/lib/duration";
import { cn } from "@/lib/utils";
import { MAX_ENTRY_MINUTES } from "@/types/skillDashboardTypes";

/** One-tap amounts (owner decision: no timer, log after the fact). */
export const QUICK_MINUTES = [25, 50, 60, 120];

/** Log `minutes` ending now, then offer Undo. Shared by the chips and the custom field. */
function useQuickLog(sandboxId: string, sandboxName: string) {
  const { log, remove } = useLogSandboxTime(sandboxId);
  return {
    pending: log.isPending,
    submit(minutes: number, title?: string | null) {
      if (minutes > MAX_ENTRY_MINUTES) return;
      log.mutate(sessionNow(minutes, title), {
        onSuccess: (entry) =>
          undoToast(`Logged ${formatDuration(minutes)} on “${truncate(sandboxName)}”`, () =>
            remove.mutate(entry, { onError: () => toast.error("Couldn't undo that session") })
          ),
        onError: (e) => toast.error(e.message || "Couldn't log the session"),
      });
    },
  };
}

/** Compact chips for the sandbox card. */
export function QuickLogChips({
  sandboxId,
  sandboxName,
  className,
}: {
  sandboxId: string;
  sandboxName: string;
  className?: string;
}) {
  const { submit } = useQuickLog(sandboxId, sandboxName);
  return (
    <div className={cn("flex flex-wrap items-center gap-1", className)}>
      {QUICK_MINUTES.map((m) => (
        <Button
          key={m}
          size="xs"
          variant="secondary"
          className="tabular px-2"
          onClick={() => submit(m)}
          aria-label={`Log ${formatDuration(m)} on ${sandboxName}`}
        >
          +{formatDuration(m)}
        </Button>
      ))}
    </div>
  );
}

const STEP = 15;
/** Ruler: 0–3h (the per-entry cap), one tick per 15 min, a taller one every hour. */
const RULER_TICKS = MAX_ENTRY_MINUTES / STEP + 1;

/**
 * The detail page's log panel, the same control as the tracker's "Time
 * available": − / + in 15-minute steps (or type "1h 30m", "90", "1:30"), a
 * ruler, one-tap amounts and one button. Ends now on the local date. Max 3h
 * per entry, with a warning instead of a silent failure.
 */
export function QuickLogPanel({
  sandboxId,
  sandboxName,
  lastTitle,
  durationRef,
}: {
  sandboxId: string;
  sandboxName: string;
  lastTitle: string | null;
  /** The duration field, focused by the L shortcut. */
  durationRef?: Ref<HTMLInputElement>;
}) {
  const { submit } = useQuickLog(sandboxId, sandboxName);
  const [title, setTitle] = useState(lastTitle ?? "");
  const [minutes, setMinutes] = useState(60);
  // Text while the field is being typed in; null shows `minutes`.
  const [draft, setDraft] = useState<string | null>(null);

  const parsed = draft === null ? minutes : parseDuration(draft);
  const tooLong = parsed !== null && parsed > MAX_ENTRY_MINUTES;
  const invalid = draft !== null && draft.trim() !== "" && parsed === null;
  const canLog = parsed !== null && parsed > 0 && !tooLong;

  const step = (by: number) => {
    setDraft(null);
    setMinutes((m) => Math.min(Math.max((parsed ?? m) + by, STEP), MAX_ENTRY_MINUTES));
  };

  const commitDraft = () => {
    if (draft === null) return;
    if (parsed !== null && parsed > 0 && !tooLong) {
      setMinutes(parsed);
      setDraft(null);
    }
  };

  const log = () => {
    if (!canLog || parsed === null) return;
    submit(parsed, title);
    setMinutes(parsed);
    setDraft(null);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      log();
    } else if (e.key === "Escape") {
      setDraft(null);
      e.currentTarget.blur();
    } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      step(e.key === "ArrowUp" ? STEP : -STEP);
    }
  };

  const marker = Math.min(parsed ?? 0, MAX_ENTRY_MINUTES) / MAX_ENTRY_MINUTES;

  return (
    <div className="space-y-3">
      <Input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && e.currentTarget.blur()}
        placeholder="What did you work on? (optional)"
        aria-label="Session title"
        maxLength={200}
      />

      <div className="flex items-center justify-between">
        <Button
          variant="secondary"
          size="icon"
          className="size-11 rounded-full bg-surface-3 hover:bg-border-strong"
          aria-label="15 minutes less"
          disabled={(parsed ?? 0) <= STEP}
          onClick={() => step(-STEP)}
        >
          <Minus />
        </Button>
        <input
          ref={durationRef}
          value={draft ?? formatDuration(minutes)}
          onChange={(e) => setDraft(e.target.value)}
          onFocus={(e) => e.currentTarget.select()}
          onBlur={commitDraft}
          onKeyDown={onKeyDown}
          aria-label="Session length"
          aria-invalid={tooLong || invalid}
          aria-describedby={tooLong || invalid ? "sandbox-duration-hint" : undefined}
          className={cn(
            "tabular h-14 w-44 rounded-lg bg-transparent text-center text-[40px] leading-none font-medium tracking-tight text-foreground outline-none focus:bg-card focus:ring-1 focus:ring-border-strong dark:focus:bg-surface-3",
            (tooLong || invalid) && "text-warning"
          )}
        />
        <Button
          variant="secondary"
          size="icon"
          className="size-11 rounded-full bg-surface-3 hover:bg-border-strong"
          aria-label="15 minutes more"
          disabled={(parsed ?? 0) >= MAX_ENTRY_MINUTES}
          onClick={() => step(STEP)}
        >
          <Plus />
        </Button>
      </div>

      <div aria-hidden className="relative mx-1 flex h-6 items-center justify-between">
        {Array.from({ length: RULER_TICKS }, (_, i) => (
          <span key={i} className={cn("w-px bg-border-strong", i % 4 === 0 ? "h-4" : "h-2.5")} />
        ))}
        <span
          className="absolute top-0 h-6 w-0.5 -translate-x-1/2 rounded-full bg-success transition-[left] duration-300"
          style={{ left: `${marker * 100}%` }}
        />
      </div>

      <div className="grid grid-cols-4 gap-1.5">
        {QUICK_MINUTES.map((m) => {
          const active = draft === null && minutes === m;
          return (
            <button
              key={m}
              type="button"
              aria-pressed={active}
              onClick={() => {
                setDraft(null);
                setMinutes(m);
              }}
              className={cn(
                "tabular h-9 rounded-full text-sm transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring",
                active ? "bg-foreground text-background" : "bg-surface-3 text-muted-foreground hover:text-foreground"
              )}
            >
              {formatDuration(m)}
            </button>
          );
        })}
      </div>

      <Button variant="brand" className="h-11 w-full rounded-xl text-[15px]" disabled={!canLog} onClick={log}>
        Log{canLog && parsed ? ` ${formatDuration(parsed)}` : ""}
      </Button>

      {tooLong || invalid ? (
        <p
          id="sandbox-duration-hint"
          role="alert"
          className="flex items-center gap-1.5 rounded-md bg-warning-soft px-2 py-1.5 text-xs text-warning"
        >
          <AlertTriangle className="size-3.5 shrink-0" aria-hidden />
          {tooLong ? "Max 3h per entry; split longer sessions" : "Try “45m”, “1h 30m” or “1:30”"}
        </p>
      ) : (
        <p className="text-center text-xs text-subtle-foreground">
          Ends now, on today&apos;s date · up to 3h · press <Kbd>L</Kbd> to jump here
        </p>
      )}
    </div>
  );
}

export function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="rounded border border-border bg-surface-2 px-1 font-mono text-[11px] text-muted-foreground">
      {children}
    </kbd>
  );
}

const truncate = (s: string, n = 32) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
