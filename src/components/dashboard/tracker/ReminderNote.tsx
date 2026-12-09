"use client";

import { Pin } from "lucide-react";
import { cn } from "@/lib/utils";
import { InlineText } from "./fields";

/** Longer notes get smaller text, so a long note still fits under the date. */
function noteSize(length: number): string {
  if (length <= 80) return "text-[15px] leading-snug";
  if (length <= 200) return "text-sm leading-snug";
  return "text-[13px] leading-normal";
}

/**
 * The note to self, as one quiet line under the day's name. Carried forward to
 * new days. Click the text to change it.
 */
export function ReminderNote({
  value,
  onChange,
  readOnly,
  className,
}: {
  value: string | null;
  onChange: (next: string) => void;
  readOnly?: boolean;
  className?: string;
}) {
  if (readOnly && !value) return null;
  const empty = !value;

  return (
    <div aria-label="Note to self" role="group" className={cn("flex max-w-2xl items-start gap-2", className)}>
      <Pin
        className={cn("mt-[0.3rem] size-3.5 shrink-0", empty ? "text-subtle-foreground" : "text-chart-2")}
        aria-hidden
      />
      <div className="min-w-0 flex-1">
        <InlineText
          value={value}
          onCommit={onChange}
          multiline
          readOnly={readOnly}
          maxLength={400}
          placeholder="Pin a note to yourself. It stays on every day."
          aria-label="Note to self"
          className={cn(empty ? "text-sm text-muted-foreground" : cn(noteSize(value.length), "font-medium text-foreground"))}
        />
      </div>
    </div>
  );
}
