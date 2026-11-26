"use client";

import { Flag } from "lucide-react";
import { ConsistencyCard } from "@/components/dashboard/home/ConsistencyCard";
import { MilestoneDial } from "@/components/dashboard/sandbox/MilestoneDial";
import { Card, CardHeader, CardTitle, Well } from "@/components/ui/card";
import { TooltipProvider } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { demoInsights, demoSandbox } from "./demo-data";

/**
 * Real dashboard components with sample data. They're illustrations, so they
 * are inert (no focus, no clicks) and hidden from assistive tech; the
 * surrounding copy describes them.
 */
function Inert({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div inert aria-hidden className={cn("select-none", className)}>
      <TooltipProvider>{children}</TooltipProvider>
    </div>
  );
}

/** The sandbox dial with named 20h milestones. */
export function SandboxPreview() {
  return (
    <Inert>
      <Card>
        <CardHeader>
          <CardTitle>
            <Flag />
            {demoSandbox.name}
          </CardTitle>
        </CardHeader>
        <Well className="grid items-center gap-6 px-6 py-6 sm:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
          <MilestoneDial
            targetHours={demoSandbox.targetHours}
            totalMinutes={demoSandbox.totalMinutes}
            markers={demoSandbox.markers}
            activeMark={null}
            onSelectMarker={() => {}}
            className="max-w-[260px]"
          />
          <ol className="space-y-1.5 text-sm">
            {demoSandbox.markers.map((m) => (
              <li key={m.hourMark} className="flex items-center gap-3">
                <span
                  className={cn(
                    "size-2 shrink-0 rounded-full",
                    m.reached ? "bg-brand" : m.next ? "border-2 border-brand" : "bg-border-strong"
                  )}
                />
                <span className="tabular w-10 text-muted-foreground">{m.hourMark}h</span>
                <span className={cn("truncate", m.label ? "text-foreground" : "text-subtle-foreground")}>
                  {m.label ?? "Unnamed"}
                </span>
              </li>
            ))}
          </ol>
        </Well>
      </Card>
    </Inert>
  );
}

/** The 28-day consistency grid from the home dashboard. */
export function ConsistencyPreview() {
  return (
    <Inert>
      <ConsistencyCard insights={demoInsights} />
    </Inert>
  );
}
