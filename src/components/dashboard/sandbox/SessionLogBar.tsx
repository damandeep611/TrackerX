"use client";

import { type KeyboardEvent, type Ref, useState } from "react";
import { AlertTriangle, Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDuration, parseDuration } from "@/lib/duration";
import { splitTitleTime } from "@/lib/tracker";
import { cn } from "@/lib/utils";
import type { SandboxLog } from "@/types/sandbox";
import { MAX_ENTRY_MINUTES } from "@/types/skillDashboardTypes";
import { QUICK_MINUTES, useQuickLog } from "./QuickLog";

const STEP = 15;
const RECENT_TITLES = 4;

/** What's in the log line. Lives in the card so its ruler can show where the session will land. */
export function useSessionDraft(lastTitle: string | null) {
  const [title, setTitle] = useState(lastTitle ?? "");
  const [minutes, setMinutes] = useState(60);
  // Text while the length field is being typed in; null shows `minutes`.
  const [draft, setDraft] = useState<string | null>(null);

  // A time at the end of the title ("Parser tests 1h30") sets the length.
  const typed = splitTitleTime(title);
  const parsed = draft !== null ? parseDuration(draft) : (typed?.minutes ?? minutes);
  const tooLong = parsed !== null && parsed > MAX_ENTRY_MINUTES;

  return {
    title,
    setTitle: (next: string) => {
      setTitle(next);
      setDraft(null);
    },
    /** The title without its time. */
    cleanTitle: typed?.title ?? title,
    fromTitle: typed !== null && draft === null,
    draft,
    setDraft,
    parsed,
    tooLong,
    invalid: draft !== null && draft.trim() !== "" && parsed === null,
    /** Null when it can't be logged as it is. */
    ready: parsed !== null && !tooLong ? parsed : null,
    /** Picking a length takes over from one typed in the title. */
    pick: (next: number) => {
      if (typed) setTitle(typed.title);
      setDraft(null);
      setMinutes(next);
    },
  };
}

export type SessionDraft = ReturnType<typeof useSessionDraft>;

/** One line to log a session: what, how long, Log (wraps by its own width, so the sidebar doesn't squeeze it). Ends now, on the local date, max 3h. */
export function SessionLogBar({
  sandboxId,
  sandboxName,
  logs,
  form,
  durationRef,
  onLogged,
}: {
  sandboxId: string;
  sandboxName: string;
  /** Newest first; recent titles come from here. */
  logs: SandboxLog[];
  form: SessionDraft;
  /** The length field, focused by the L shortcut. */
  durationRef?: Ref<HTMLInputElement>;
  onLogged: () => void;
}) {
  const { submit } = useQuickLog(sandboxId, sandboxName);
  const [listOpen, setListOpen] = useState(false);
  const { parsed, ready, tooLong, invalid } = form;

  const recent: string[] = [];
  for (const { title } of logs) {
    if (title && title !== form.cleanTitle.trim() && !recent.includes(title)) recent.push(title);
    if (recent.length === RECENT_TITLES) break;
  }

  const step = (by: number) => form.pick(Math.min(Math.max((parsed ?? 60) + by, STEP), MAX_ENTRY_MINUTES));

  const log = () => {
    if (ready === null) return;
    submit(ready, form.cleanTitle);
    form.pick(ready);
    setListOpen(false);
    onLogged();
  };

  const onLengthKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      log();
    } else if (e.key === "Escape") {
      form.setDraft(null);
      e.currentTarget.blur();
    } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      step(e.key === "ArrowUp" ? STEP : -STEP);
    }
  };

  return (
    <div className="@container border-t border-border px-4 py-3.5 sm:px-5">
      <div className="grid grid-cols-[minmax(0,1fr)_7.5rem] items-center gap-x-3 gap-y-2.5 @2xl:grid-cols-[minmax(0,1fr)_auto_7.5rem] @4xl:grid-cols-[minmax(0,1fr)_auto_auto_7.5rem]">
        <div
          className="relative @max-2xl:col-span-2"
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) setListOpen(false);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") setListOpen(false);
          }}
        >
          <Input
            value={form.title}
            onChange={(e) => {
              form.setTitle(e.target.value);
              setListOpen(true);
            }}
            onFocus={(e) => {
              e.currentTarget.select();
              setListOpen(true);
            }}
            onClick={() => setListOpen(true)}
            onKeyDown={(e) => {
              if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
              e.preventDefault();
              log();
            }}
            placeholder="What did you work on? e.g. Parser tests 1h30"
            aria-label="Session title. A time at the end sets the length"
            autoComplete="off"
            maxLength={200}
            className="h-10"
          />
          {listOpen && recent.length > 0 && (
            <div className="absolute inset-x-0 top-full z-30 mt-1.5 animate-in rounded-xl border border-border-strong bg-popover p-1 shadow-raised duration-150 fade-in slide-in-from-top-1">
              <p className="px-2.5 pt-1 pb-0.5 text-[11px] text-muted-foreground">Worked on lately</p>
              {recent.map((title) => (
                <button
                  key={title}
                  type="button"
                  onClick={() => {
                    // Keep a length that was typed in the title being replaced.
                    if (form.fromTitle && ready !== null) form.pick(ready);
                    form.setTitle(title);
                    setListOpen(false);
                  }}
                  className="block h-8 w-full truncate rounded-lg px-2.5 text-left text-[13px] outline-none hover:bg-surface-3 focus-visible:bg-surface-3"
                >
                  {title}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-0.5 @max-2xl:row-start-3">
          <StepButton label="15 minutes less" disabled={(parsed ?? 0) <= STEP} onClick={() => step(-STEP)}>
            <Minus />
          </StepButton>
          <input
            ref={durationRef}
            value={form.draft ?? (parsed ? formatDuration(parsed) : "")}
            onChange={(e) => form.setDraft(e.target.value)}
            onFocus={(e) => e.currentTarget.select()}
            onBlur={() => {
              if (form.draft !== null && ready !== null) form.pick(ready);
            }}
            onKeyDown={onLengthKey}
            aria-label="Session length"
            aria-keyshortcuts="L"
            title="Press L to jump here"
            aria-invalid={tooLong || invalid}
            aria-describedby={tooLong || invalid ? "sandbox-length-hint" : undefined}
            className={cn(
              "tabular h-9 w-[5.25rem] rounded-lg bg-transparent text-center text-lg font-medium tracking-tight transition-colors outline-none hover:bg-surface-2 focus:bg-surface-3",
              form.fromTitle && "text-brand",
              (tooLong || invalid) && "text-warning"
            )}
          />
          <StepButton label="15 minutes more" disabled={(parsed ?? 0) >= MAX_ENTRY_MINUTES} onClick={() => step(STEP)}>
            <Plus />
          </StepButton>
        </div>

        <div className="flex gap-1.5 @max-4xl:order-1 @max-4xl:col-span-full @max-2xl:order-none @max-2xl:row-start-2 @max-2xl:grid @max-2xl:grid-cols-4">
          {QUICK_MINUTES.map((m) => {
            const active = form.draft === null && parsed === m;
            return (
              <button
                key={m}
                type="button"
                aria-pressed={active}
                onClick={() => form.pick(m)}
                className={cn(
                  "tabular h-8 rounded-full px-3 text-[13px] transition-[background-color,color,scale] outline-none focus-visible:ring-[3px] focus-visible:ring-ring active:scale-95",
                  active ? "bg-foreground text-background" : "bg-surface-3 text-muted-foreground hover:text-foreground"
                )}
              >
                {formatDuration(m)}
              </button>
            );
          })}
        </div>

        <Button variant="brand" className="tabular h-10 px-2" disabled={ready === null} onClick={log}>
          Log{ready !== null && ` ${formatDuration(ready)}`}
        </Button>
      </div>

      {(tooLong || invalid) && (
        <p
          id="sandbox-length-hint"
          role="alert"
          className="mt-2.5 flex items-center gap-1.5 rounded-md bg-warning-soft px-2 py-1.5 text-xs text-warning"
        >
          <AlertTriangle className="size-3.5 shrink-0" aria-hidden />
          {tooLong ? "Max 3h per entry; split longer sessions" : "Try “45m”, “1h 30m” or “1:30”"}
        </p>
      )}
    </div>
  );
}

function StepButton({ label, ...props }: React.ComponentProps<typeof Button> & { label: string }) {
  return (
    <Button
      variant="secondary"
      size="icon"
      aria-label={label}
      className="rounded-full bg-surface-3 hover:bg-border-strong active:scale-90"
      {...props}
    />
  );
}
