"use client";

import { Moon } from "lucide-react";
import { Card, CardAction, CardHeader, CardTitle, Well } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { formatDuration } from "@/lib/duration";
import { formatShortDate, shiftDate } from "@/lib/tracker";
import { cn } from "@/lib/utils";
import type { TrackerDay, TrackerDayActions } from "@/types/tracker";
import { InlineText } from "./fields";
import { TomorrowList } from "./TomorrowCard";

/**
 * End of day: what moves on, one thing learned, and tomorrow's list. Everything
 * saves as you type; tomorrow offers to import it when you open it.
 */
export function EndOfDayCard({
  day,
  readOnly,
  actions,
}: {
  day: TrackerDay;
  readOnly?: boolean;
  actions: Pick<
    TrackerDayActions,
    "updateDay" | "updateTask" | "addTomorrow" | "updateTomorrow" | "removeTomorrow"
  >;
}) {
  const open = day.tasks.filter((t) => !t.done);
  const done = day.tasks.length - open.length;
  // Once closed, the carried tasks are already on the Tomorrow list.
  const carried = day.closedAt ? [] : open.filter((t) => t.carry);
  const tomorrowMinutes = day.tomorrow.reduce((a, t) => a + (t.estimateMinutes ?? 0), 0);
  const nextDay = formatShortDate(shiftDate(day.date, 1));

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <Moon />
          End of day
        </CardTitle>
        {day.tasks.length > 0 && (
          <CardAction className="text-xs text-muted-foreground">
            <span className="tabular">
              {done}/{day.tasks.length}
            </span>
            &nbsp;done
          </CardAction>
        )}
      </CardHeader>

      <Well className="divide-y divide-border/70 p-0">
        {/* Carry over */}
        <Section
          label="Carry over"
          hint={
            open.length === 0
              ? undefined
              : day.closedAt
                ? `Ticked tasks moved to ${nextDay}'s list.`
                : `Ticked tasks move to ${nextDay}'s list when you close the day.`
          }
        >
          {open.length === 0 ? (
            <p className="text-[13px] text-muted-foreground">
              {day.tasks.length === 0 ? "No tasks yet." : "Everything is done. Nothing to carry over."}
            </p>
          ) : (
            <ul className="space-y-1">
              {open.map((t) => (
                <li key={t.id}>
                  <label
                    className={cn(
                      "-mx-1.5 flex items-start gap-2.5 rounded-md px-1.5 py-1 text-[13px] leading-5 transition-colors",
                      !readOnly && !day.closedAt && "cursor-pointer hover:bg-surface-3/70"
                    )}
                  >
                    <Checkbox
                      checked={t.carry}
                      disabled={readOnly || !!day.closedAt}
                      onCheckedChange={(v) => actions.updateTask(t.id, { carry: v === true })}
                      className="mt-0.5 data-[state=checked]:border-brand data-[state=checked]:bg-brand data-[state=checked]:text-brand-foreground dark:data-[state=checked]:bg-brand"
                    />
                    <span className={cn("min-w-0 flex-1 wrap-break-word", t.carry ? "text-foreground" : "text-muted-foreground")}>
                      {t.title}
                    </span>
                    {t.estimateMinutes ? (
                      <span className="tabular text-xs text-subtle-foreground">{formatDuration(t.estimateMinutes)}</span>
                    ) : null}
                  </label>
                </li>
              ))}
            </ul>
          )}
        </Section>

        {/* One thing learned */}
        <Section label="One thing I learned">
          <InlineText
            value={day.learned}
            onCommit={(learned) => actions.updateDay({ learned: learned || null })}
            multiline
            readOnly={readOnly}
            maxLength={1000}
            placeholder="What would you tell yourself tomorrow morning?"
            aria-label="One thing I learned"
            className={cn(
              "min-h-[3.25rem] text-[13px] leading-relaxed text-foreground",
              !readOnly && "bg-card/60 ring-1 ring-border/70 dark:bg-surface-3/30"
            )}
          />
          {readOnly && !day.learned && <p className="text-[13px] text-subtle-foreground">Nothing written.</p>}
        </Section>

        {/* Tomorrow */}
        <Section
          label={`Tomorrow · ${nextDay}`}
          meta={
            tomorrowMinutes > 0 || carried.length > 0
              ? [
                  tomorrowMinutes > 0 ? `${formatDuration(tomorrowMinutes)} planned` : null,
                  carried.length > 0 ? `+${carried.length} carried` : null,
                ]
                  .filter(Boolean)
                  .join(" · ")
              : undefined
          }
        >
          <TomorrowList items={day.tomorrow} dayDate={day.date} readOnly={readOnly} actions={actions} />
        </Section>
      </Well>
    </Card>
  );
}

function Section({
  label,
  hint,
  meta,
  children,
}: {
  label: string;
  hint?: string;
  meta?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-2 px-4 py-3.5">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-xs font-medium text-muted-foreground">{label}</h3>
        {meta && <span className="text-[11px] text-subtle-foreground">{meta}</span>}
      </div>
      {children}
      {hint && <p className="text-[11px] text-subtle-foreground">{hint}</p>}
    </section>
  );
}
