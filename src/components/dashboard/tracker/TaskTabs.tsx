"use client";

import { useState, type ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { RollingText } from "@/components/ui/metric";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

export type TaskTabId = "next" | "done" | "backlog";

export type TaskTab = {
  id: TaskTabId;
  label: string;
  count: number;
  /** Second line under the count: time planned, logged, how long items waited. */
  sub?: string;
  /** Token class for the small dot (bg-brand, bg-success, bg-warning). */
  dot: string;
  content: ReactNode;
};

/**
 * Up next / Done / Backlog as three tabs in one card, each tab carrying its
 * count and a time, so the lists don't stack down the page. Wrap up sits in
 * the footer whatever tab is open.
 */
export function TaskTabs({ tabs, footer }: { tabs: TaskTab[]; footer?: ReactNode }) {
  const [tab, setTab] = useState<TaskTabId>("next");

  return (
    <Card>
      <Tabs value={tab} onValueChange={(v) => setTab(v as TaskTabId)} className="gap-3">
        <TabsList
          aria-label="Tasks"
          className="grid h-auto w-full grid-cols-3 gap-1.5 rounded-none border-0 bg-transparent p-0"
        >
          {tabs.map((t) => (
            <TabsTrigger
              key={t.id}
              value={t.id}
              className={cn(
                "h-auto min-w-0 flex-col items-stretch justify-start gap-1 rounded-xl border border-border px-3 py-2 text-left whitespace-normal",
                "data-[state=active]:border-border-strong data-[state=active]:bg-surface-2 data-[state=active]:shadow-none dark:data-[state=active]:bg-surface-2"
              )}
            >
              <span className="flex items-center gap-2">
                <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", t.dot)} />
                {t.label}
              </span>
              <span className="flex min-w-0 items-baseline gap-1.5">
                <RollingText value={String(t.count)} className="tabular text-[15px] text-foreground" />
                {t.sub && <span className="truncate text-xs font-normal text-muted-foreground">{t.sub}</span>}
              </span>
            </TabsTrigger>
          ))}
        </TabsList>
        {tabs.map((t) => (
          <TabsContent key={t.id} value={t.id} className="flex min-w-0 flex-col gap-3">
            {t.content}
          </TabsContent>
        ))}
      </Tabs>
      {footer}
    </Card>
  );
}
