"use client"

import * as React from "react"

import { cn } from "@/lib/utils"

/** Pick one of a few short options (theme, clock style): a recessed track with a raised choice. */
function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  className,
}: {
  /** Null while the saved choice isn't known yet. */
  value: T | null
  options: ReadonlyArray<{ value: T; label: string; icon?: React.ComponentType<{ className?: string }> }>
  onChange: (value: T) => void
  label: string
  className?: string
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn("grid auto-cols-fr grid-flow-col gap-0.5 rounded-lg bg-surface-2 p-0.5", className)}
    >
      {options.map(({ value: v, label: text, icon: Icon }) => (
        <button
          key={v}
          type="button"
          aria-pressed={v === value}
          onClick={() => onChange(v)}
          className={cn(
            "flex h-7 items-center justify-center gap-1.5 rounded-md px-2.5 text-xs font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring",
            v === value ? "bg-card text-foreground shadow-panel dark:bg-surface-3" : "text-muted-foreground hover:text-foreground"
          )}
        >
          {Icon && <Icon className="size-3.5" />}
          {text}
        </button>
      ))}
    </div>
  )
}

export { Segmented }
