"use client";

import { useState, type ReactNode } from "react";
import { motion } from "motion/react";
import { Card } from "@/components/ui/card";
import { RollingText } from "@/components/ui/metric";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ease } from "@/lib/motion";

export type TaskTabId = "next" | "done" | "backlog";

export type TaskTab = {
  id: TaskTabId;
  label: string;
  count: number;
  /** After the count: time left, logged, how long items waited. */
  sub?: string;
  content: ReactNode;
};

/**
 * Up next / Done / Backlog on one line, in one card, each with its count and a
 * time. The marker slides to the open tab and its list comes in from that side.
 * Wrap up sits in the footer whatever tab is open.
 */
export function TaskTabs({ tabs, footer }: { tabs: TaskTab[]; footer?: ReactNode }) {
  const [{ tab, from }, setOpen] = useState<{ tab: TaskTabId; from: number }>({ tab: "next", from: 0 });
  const indexOf = (id: string) => tabs.findIndex((t) => t.id === id);

  return (
    <Card className="@container">
      <Tabs
        value={tab}
        onValueChange={(v) => setOpen({ tab: v as TaskTabId, from: indexOf(v) > indexOf(tab) ? 18 : -18 })}
        className="gap-1.5"
      >
        <TabsList aria-label="Tasks" className="grid h-10 w-full grid-cols-3 gap-0 border-0 bg-transparent p-0">
          {tabs.map((t) => (
            <TabsTrigger
              key={t.id}
              value={t.id}
              className="group/tab relative min-w-0 gap-2 rounded-xl px-2 text-sm data-[state=active]:bg-transparent data-[state=active]:shadow-none dark:data-[state=active]:bg-transparent"
            >
              {t.id === tab && (
                <motion.span
                  layoutId="task-tab"
                  aria-hidden
                  className="absolute inset-0 rounded-xl border border-border-strong bg-surface-2"
                  transition={{ duration: 0.28, ease: ease.out }}
                />
              )}
              <span className="relative flex items-center gap-1.5">
                {t.label}
                <RollingText value={String(t.count)} className="tabular" />
              </span>
              {t.sub && (
                <span className="relative hidden min-w-0 truncate text-xs font-normal text-muted-foreground group-data-[state=active]/tab:@md:inline @2xl:inline">
                  {t.sub}
                </span>
              )}
            </TabsTrigger>
          ))}
        </TabsList>
        {tabs.map((t) => (
          <TabsContent key={t.id} value={t.id}>
            <motion.div
              className="flex min-w-0 flex-col gap-3"
              // The first list is just there; later ones slide in.
              initial={from === 0 ? false : { opacity: 0, x: from }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.26, ease: ease.out }}
            >
              {t.content}
            </motion.div>
          </TabsContent>
        ))}
      </Tabs>
      {footer}
    </Card>
  );
}
