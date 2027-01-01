"use client";

import { useState, type ReactNode } from "react";
import { Archive } from "lucide-react";
import { Card, CardAction, CardHeader, CardTitle, Well } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatDuration } from "@/lib/duration";
import { cn } from "@/lib/utils";
import type { TrackerDay, TrackerDayActions } from "@/types/tracker";
import { logEntries, TodayLogList } from "./TodayLog";
import { TomorrowList } from "./TomorrowCard";

type RailTab = "log" | "tomorrow" | "backlog";
type TomorrowActions = Pick<TrackerDayActions, "addTomorrow" | "updateTomorrow" | "removeTomorrow">;

/**
 * Under the dial: the day's log, the next day's list and the backlog as tabs of one
 * card, so they don't stack. A tab with nothing to show (no tasks yet, or an empty
 * read-only list) is left out; with only the backlog left, it has a plain title.
 */
export function DayRailCard({
  day,
  isToday,
  tomorrowLabel,
  readOnly,
  actions,
  backlog,
}: {
  day: TrackerDay;
  isToday: boolean;
  /** "Tomorrow", or the next day's name when looking at a past day. */
  tomorrowLabel: string;
  readOnly?: boolean;
  actions: TomorrowActions;
  /** The backlog's list, its count, and whether some of it has waited a while (the count turns amber). */
  backlog: { count: number; old: boolean; content: ReactNode };
}) {
  const [picked, setPicked] = useState<RailTab>("log");
  const entries = logEntries(day);
  const logTotal = entries.reduce((s, e) => s + e.minutes, 0);
  const tomorrowMinutes = day.tomorrow.reduce((s, t) => s + (t.estimateMinutes ?? 0), 0);

  const tabs: { id: RailTab; label: string; meta: string; className?: string; content: ReactNode }[] = [];
  if (day.tasks.length > 0) {
    tabs.push({
      id: "log",
      label: isToday ? "Today's log" : "Day log",
      meta: logTotal > 0 ? formatDuration(logTotal) : "",
      // The narrowest rail has no room for it; the dial shows the same total.
      className: "lg:max-xl:hidden max-sm:hidden",
      content: <TodayLogList entries={entries} />,
    });
  }
  if (!readOnly || day.tomorrow.length > 0) {
    tabs.push({
      id: "tomorrow",
      label: tomorrowLabel,
      meta: day.tomorrow.length > 0 ? String(day.tomorrow.length) : "",
      content: (
        <>
          <Well className="space-y-1 px-3 py-2.5">
            <TomorrowList items={day.tomorrow} dayDate={day.date} readOnly={readOnly} actions={actions} />
          </Well>
          {tomorrowMinutes > 0 && (
            <p className="tabular px-2.5 pt-2 pb-1 text-xs text-muted-foreground">{formatDuration(tomorrowMinutes)} planned</p>
          )}
        </>
      ),
    });
  }
  tabs.push({
    id: "backlog",
    label: "Backlog",
    meta: backlog.count > 0 ? String(backlog.count) : "",
    className: backlog.old ? "text-warning" : undefined,
    content: backlog.content,
  });

  if (tabs.length === 1) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>
            <Archive />
            Backlog
          </CardTitle>
          <CardAction className="tabular text-xs text-muted-foreground">{tabs[0].meta}</CardAction>
        </CardHeader>
        {tabs[0].content}
      </Card>
    );
  }

  // The picked tab can be gone on another day.
  const active = tabs.some((t) => t.id === picked) ? picked : tabs[0].id;
  return (
    <Card>
      <Tabs value={active} onValueChange={(v) => setPicked(v as RailTab)} className="gap-3">
        <CardHeader className="px-1 pt-1">
          <TabsList glide aria-label="Log, next day and backlog" className="w-full">
            {tabs.map((t) => (
              <TabsTrigger key={t.id} value={t.id} className="flex-auto px-2">
                {t.label}
                {t.meta && <span className={cn("tabular font-normal text-muted-foreground", t.className)}>{t.meta}</span>}
              </TabsTrigger>
            ))}
          </TabsList>
        </CardHeader>
        {tabs.map((t) => (
          <TabsContent key={t.id} value={t.id}>
            {t.content}
          </TabsContent>
        ))}
      </Tabs>
    </Card>
  );
}
