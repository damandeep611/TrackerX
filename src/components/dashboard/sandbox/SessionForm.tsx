"use client";

import { useState, type RefObject } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RollingText } from "@/components/ui/metric";
import { formatDuration, parseDuration } from "@/lib/duration";
import { recentTitles, usualLength } from "@/lib/sandbox-stack";
import { splitTitleTime } from "@/lib/tracker";
import { cn } from "@/lib/utils";
import type { SandboxLog } from "@/types/sandbox";
import { MAX_ENTRY_MINUTES } from "@/types/skillDashboardTypes";

const LENGTHS = [25, 50, 60, 90, 120];
const TITLES_SHOWN = 4;

/** What's being entered. Lives in the page so the layers can show where it will land. */
export function useSessionDraft(lastTitle: string | null) {
  const [text, setText] = useState("");
  const [minutes, setMinutes] = useState(50);

  // "Parser tests 1h30" sets the length; so does "1h30" alone, which goes on with the last title.
  const typed = splitTitleTime(text);
  const alone = typed === null && /[hm:]/i.test(text) ? parseDuration(text) : null;
  const length = typed?.minutes ?? alone ?? minutes;
  const own = (typed?.title ?? (alone !== null ? "" : text)).trim();

  return {
    text,
    setText,
    length,
    /** Typed here, without its time; empty to go on with the last one. */
    own,
    title: own || lastTitle,
    tooLong: length > MAX_ENTRY_MINUTES,
    /** Takes over from a length typed in the text. */
    pick(next: number) {
      setText(own);
      setMinutes(next);
    },
    choose(title: string, next: number | null) {
      setText(title);
      if (next !== null) setMinutes(next);
    },
    clear() {
      setMinutes(Math.min(length, MAX_ENTRY_MINUTES));
      setText("");
    },
  };
}

export type SessionDraft = ReturnType<typeof useSessionDraft>;

/** One field and Log. Under it lengths to tap, and what was worked on lately with its usual length. */
export function SessionForm({
  logs,
  draft,
  inputRef,
  onLog,
}: {
  /** Newest first. */
  logs: SandboxLog[];
  draft: SessionDraft;
  inputRef: RefObject<HTMLInputElement | null>;
  onLog: () => void;
}) {
  const titles = recentTitles(logs, TITLES_SHOWN);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!draft.tooLong) onLog();
      }}
    >
      <div className="flex h-[3.25rem] items-center gap-2 rounded-2xl border border-border bg-card pr-2 pl-4 shadow-panel transition-[border-color,box-shadow] focus-within:border-(--c)/60 focus-within:ring-[3px] focus-within:ring-(--c)/20 hover:border-border-strong dark:bg-surface-2">
        <input
          ref={inputRef}
          value={draft.text}
          onChange={(e) => draft.setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") e.currentTarget.blur();
          }}
          placeholder={draft.title ?? "What did you work on?"}
          aria-label="What you worked on. A time at the end, like 1h 30m, sets the length"
          aria-keyshortcuts="L"
          aria-invalid={draft.tooLong}
          autoComplete="off"
          maxLength={200}
          className="h-full min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-subtle-foreground"
        />
        <Button type="submit" variant="brand" disabled={draft.tooLong} className="rounded-xl [--tone-text:var(--c)] [--tone-foreground:white] [--tone:var(--c)]">
          Log <RollingText value={formatDuration(draft.length)} className="tabular" />
        </Button>
      </div>
      {draft.tooLong && (
        <p role="alert" className="mt-2 flex items-center gap-1.5 text-xs text-warning">
          <AlertTriangle className="size-3.5 shrink-0" aria-hidden />A session is 3h at most. Log longer work in parts.
        </p>
      )}

      <div role="group" aria-label="Length" className="mt-2.5 flex flex-wrap gap-1.5">
        {LENGTHS.map((m) => (
          <FormChip key={m} on={draft.length === m} onClick={() => draft.pick(m)} className="tabular">
            {formatDuration(m)}
          </FormChip>
        ))}
      </div>

      {titles.length > 0 && (
        <>
          <p className="mt-5 mb-2 text-xs text-muted-foreground">Again</p>
          <div role="group" aria-label="Worked on lately" className="flex flex-wrap gap-1.5">
            {titles.map((t) => (
              <FormChip
                key={t}
                on={draft.own.toLowerCase() === t.toLowerCase()}
                onClick={() => draft.choose(t, usualLength(logs, t))}
                className="max-w-full"
              >
                <span className="truncate">{t}</span>
              </FormChip>
            ))}
          </div>
        </>
      )}
    </form>
  );
}

function FormChip({ on, onClick, className, children }: { on: boolean; onClick: () => void; className?: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "inline-flex h-8 items-center rounded-full px-3 text-[13px] whitespace-nowrap transition-[background-color,color,scale] duration-150 outline-none focus-visible:ring-[3px] focus-visible:ring-ring active:scale-95",
        on ? "bg-foreground text-background" : "bg-surface-3 text-foreground hover:bg-border-strong",
        className
      )}
    >
      {children}
    </button>
  );
}
