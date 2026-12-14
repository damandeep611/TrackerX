"use client";

import { useState } from "react";
import { History, Sunrise } from "lucide-react";
import { Card, CardAction, CardHeader, CardTitle, Well } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatDuration } from "@/lib/duration";
import type { TrackerDay, TrackerDayActions } from "@/types/tracker";
import { logEntries, TodayLogList } from "./TodayLog";
import { TomorrowList } from "./TomorrowCard";

type RailTab = "log" | "tomorrow";
type TomorrowActions = Pick<TrackerDayActions, "addTomorrow" | "updateTomorrow" | "removeTomorrow">;

/**
 * The rail's second card: the day's log and the next day's list as two tabs in one card,
 * so they don't stack. A tab with nothing to show (no tasks yet, or an empty read-only
 * list) is left out; with one left, the card shows it under a plain title.
 */
export function DayRailCard({
  day,
  isToday,
  tomorrowLabel,
  readOnly,
  actions,
}: {
  day: TrackerDay;
  isToday: boolean;
  /** "Tomorrow", or the next day's name when looking at a past day. */
  tomorrowLabel: string;
  readOnly?: boolean;
  actions: TomorrowActions;
}) {
  const showLog = day.tasks.length > 0;
  const showTomorrow = !(readOnly && day.tomorrow.length === 0);
  const [tab, setTab] = useState<RailTab>(showLog ? "log" : "tomorrow");
  if (!showLog && !showTomorrow) return null;

  const entries = logEntries(day);
  const logTotal = entries.reduce((s, e) => s + e.minutes, 0);
  const tomorrowMinutes = day.tomorrow.reduce((s, t) => s + (t.estimateMinutes ?? 0), 0);
  const logLabel = isToday ? "Today's log" : "Day log";

  const logBody = <TodayLogList entries={entries} />;
  const tomorrowBody = (
    <Well className="space-y-1 px-3 py-2.5">
      <TomorrowList items={day.tomorrow} dayDate={day.date} readOnly={readOnly} actions={actions} />
    </Well>
  );

  if (!showLog || !showTomorrow) {
    const isLog = showLog;
    return (
      <Card>
        <CardHeader>
          <CardTitle>
            {isLog ? <History /> : <Sunrise />}
            {isLog ? logLabel : tomorrowLabel}
          </CardTitle>
          <CardAction className="tabular text-xs text-muted-foreground">
            {isLog
              ? logTotal > 0 && formatDuration(logTotal)
              : day.tomorrow.length > 0 &&
                `${day.tomorrow.length}${tomorrowMinutes > 0 ? ` · ${formatDuration(tomorrowMinutes)}` : ""}`}
          </CardAction>
        </CardHeader>
        {isLog ? logBody : tomorrowBody}
      </Card>
    );
  }

  return (
    <Card>
      <Tabs value={tab} onValueChange={(v) => setTab(v as RailTab)} className="gap-3">
        <CardHeader className="px-1 pt-1">
          <TabsList aria-label={`${logLabel} and ${tomorrowLabel}`} className="w-full">
            <TabsTrigger value="log" className="flex-1 px-2">
              {logLabel}
              {logTotal > 0 && (
                <span className="tabular font-normal text-muted-foreground">{formatDuration(logTotal)}</span>
              )}
            </TabsTrigger>
            <TabsTrigger value="tomorrow" className="flex-1 px-2">
              {tomorrowLabel}
              {day.tomorrow.length > 0 && (
                <span className="tabular font-normal text-muted-foreground">{day.tomorrow.length}</span>
              )}
            </TabsTrigger>
          </TabsList>
        </CardHeader>
        <TabsContent value="log">{logBody}</TabsContent>
        <TabsContent value="tomorrow">
          {tomorrowBody}
          {tomorrowMinutes > 0 && (
            <p className="tabular px-2.5 pt-2 pb-1 text-xs text-muted-foreground">
              {formatDuration(tomorrowMinutes)} planned
            </p>
          )}
        </TabsContent>
      </Tabs>
    </Card>
  );
}
