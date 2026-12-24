"use client"

import * as React from "react"

import { cn } from "@/lib/utils"

/** On/off switch. Label it with `aria-labelledby` / `aria-label`, or wrap it in a <label>. */
function Switch({
  checked,
  onCheckedChange,
  className,
  ...props
}: Omit<React.ComponentProps<"button">, "onChange"> & {
  checked: boolean
  onCheckedChange: (checked: boolean) => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      data-slot="switch"
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        "group/switch inline-flex h-6 w-10 shrink-0 items-center rounded-full border border-transparent p-0.5 transition-colors duration-200 outline-none focus-visible:ring-[3px] focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
        checked ? "tone-fill" : "bg-border-strong",
        className
      )}
      {...props}
    >
      <span
        aria-hidden
        className={cn(
          "size-[18px] rounded-full shadow-sm transition-[translate,width] duration-200 ease-out group-active/switch:w-[21px]",
          checked ? "translate-x-4 bg-(--fill-knob) group-active/switch:translate-x-[13px]" : "bg-white"
        )}
      />
    </button>
  )
}

export { Switch }
