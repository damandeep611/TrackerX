"use client"

import * as React from "react"
import * as TabsPrimitive from "@radix-ui/react-tabs"
import { motion } from "motion/react"

import { ease } from "@/lib/motion"
import { cn } from "@/lib/utils"

/** Pill tab switcher: a recessed track with a raised active pill. */

const ValueContext = React.createContext<string | undefined>(undefined)
/** The open tab and the pill's id, inside a `<TabsList glide>`. */
const GlideContext = React.createContext<{ value?: string; id: string } | null>(null)

function Tabs({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Root>) {
  return (
    <ValueContext.Provider value={props.value}>
      <TabsPrimitive.Root data-slot="tabs" className={cn("flex flex-col gap-4", className)} {...props} />
    </ValueContext.Provider>
  )
}

/** `glide`: the active pill slides from tab to tab. Needs `value` on `<Tabs>`. */
function TabsList({
  className,
  glide = false,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.List> & { glide?: boolean }) {
  const value = React.useContext(ValueContext)
  const id = React.useId()
  return (
    <GlideContext.Provider value={glide ? { value, id } : null}>
      <TabsPrimitive.List
        data-slot="tabs-list"
        className={cn(
          "inline-flex h-9 w-fit items-center gap-0.5 rounded-xl border border-border bg-surface-2 p-1 text-muted-foreground",
          className
        )}
        {...props}
      />
    </GlideContext.Provider>
  )
}

function TabsTrigger({ className, children, ...props }: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  const glide = React.useContext(GlideContext)
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      className={cn(
        "inline-flex h-full items-center justify-center gap-1.5 rounded-lg px-3 text-[13px] font-medium whitespace-nowrap transition-[color,background-color,box-shadow] duration-150",
        "hover:text-foreground disabled:pointer-events-none disabled:opacity-50",
        "data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-panel dark:data-[state=active]:bg-surface-3",
        "outline-none focus-visible:ring-[3px] focus-visible:ring-ring",
        "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-3.5",
        glide &&
          "relative isolate data-[state=active]:bg-transparent data-[state=active]:shadow-none dark:data-[state=active]:bg-transparent",
        className
      )}
      {...props}
    >
      {glide && glide.value === props.value && (
        <motion.span
          layoutId={glide.id}
          aria-hidden
          className="absolute inset-0 -z-10 rounded-lg bg-card shadow-panel dark:bg-surface-3"
          transition={{ duration: 0.28, ease: ease.out }}
        />
      )}
      {children}
    </TabsPrimitive.Trigger>
  )
}

function TabsContent({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      data-slot="tabs-content"
      className={cn("flex-1 outline-none", className)}
      {...props}
    />
  )
}

export { Tabs, TabsList, TabsTrigger, TabsContent }
