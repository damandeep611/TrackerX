"use client";

import { useRef } from "react";
import { Pencil, Pin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { InlineText } from "./fields";

/** Longer notes get smaller text, so a long note still fits without taking over the page. */
function noteSize(length: number): string {
  if (length <= 60) return "text-[17px] leading-snug";
  if (length <= 120) return "text-[15px] leading-snug";
  if (length <= 220) return "text-sm leading-normal";
  return "text-[13px] leading-normal";
}

/**
 * The note to self under the day header, so it stays in view while you work.
 * Carried forward to new days. Click the text (or Edit) to change it.
 */
export function ReminderNote({
  value,
  onChange,
  readOnly,
}: {
  value: string | null;
  onChange: (next: string) => void;
  readOnly?: boolean;
}) {
  const ref = useRef<HTMLElement>(null);
  if (readOnly && !value) return null;

  const focusNote = () => ref.current?.querySelector("textarea")?.focus();
  const empty = !value;

  return (
    <section
      ref={ref}
      aria-label="Note to self"
      className={cn(
        "flex items-center gap-4 rounded-2xl border py-3.5 pr-3 pl-4.5 transition-colors",
        empty
          ? "border-dashed border-border-strong focus-within:border-solid focus-within:border-chart-2/40 focus-within:bg-chart-2/10"
          : "border-chart-2/25 bg-chart-2/10"
      )}
    >
      <Pin className={cn("size-5 shrink-0", empty ? "text-subtle-foreground" : "text-chart-2")} aria-hidden />
      <div className="min-w-0 flex-1">
        {!empty && (
          <p className="text-[11px] font-medium tracking-wider text-chart-2 uppercase">Note to self</p>
        )}
        <InlineText
          value={value}
          onCommit={onChange}
          multiline
          readOnly={readOnly}
          maxLength={400}
          placeholder="Pin a note to yourself. It stays at the top of every day."
          aria-label="Note to self"
          className={cn(
            empty
              ? "text-sm text-muted-foreground"
              : cn(noteSize(value.length), "font-medium text-foreground")
          )}
        />
      </div>
      {!readOnly && !empty && (
        <Button type="button" variant="ghost" size="sm" className="shrink-0 text-muted-foreground" onClick={focusNote}>
          <Pencil className="size-3.5" aria-hidden />
          Edit
        </Button>
      )}
    </section>
  );
}
