"use client";

import { useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CornerDownLeft, CornerDownRight, Plus, Sunrise, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardHeader, CardTitle, Well } from "@/components/ui/card";
import { formatDuration } from "@/lib/duration";
import { daysAgoLabel, formatShortDate } from "@/lib/tracker";
import { listItem } from "@/lib/motion";
import { MAX_TRACKER_TITLE_LENGTH, type TomorrowItem, type TrackerDayActions } from "@/types/tracker";
import { DurationField, InlineText } from "./fields";

type TomorrowActions = Pick<TrackerDayActions, "addTomorrow" | "updateTomorrow" | "removeTomorrow">;

/** Tomorrow's list: editable lines with an estimate, plus an add row. Used in the rail and in End of day. */
export function TomorrowList({
  items,
  dayDate,
  readOnly,
  actions,
}: {
  items: TomorrowItem[];
  /** The day this list belongs to: moved items show how long ago they were first planned. */
  dayDate: string;
  readOnly?: boolean;
  actions: TomorrowActions;
}) {
  return (
    <>
      <ol className="space-y-0.5">
        <AnimatePresence initial={false}>
          {items.map((item, i) => (
            <motion.li
              key={item.id}
              layout="position"
              variants={listItem}
              initial="hidden"
              animate="show"
              exit="exit"
              className="group flex items-start gap-2"
            >
              <span className="tabular w-4 shrink-0 text-right text-xs leading-6 text-subtle-foreground">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <InlineText
                  value={item.title}
                  onCommit={(title) => actions.updateTomorrow(item.id, { title })}
                  wrap
                  required
                  readOnly={readOnly}
                  maxLength={MAX_TRACKER_TITLE_LENGTH}
                  aria-label={`Tomorrow task ${i + 1}`}
                  className="text-[13px] text-foreground"
                />
              </div>
              {item.carriedFrom && (
                <span
                  title={`Moved here when the day was closed · first planned ${formatShortDate(item.carriedFrom)}`}
                  className="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-full bg-surface-3 px-1.5 py-px text-[11px] text-muted-foreground"
                >
                  <CornerDownRight className="size-3" aria-hidden />
                  <span className="sr-only">Moved from a closed day</span>
                  {item.carriedFrom < dayDate && daysAgoLabel(item.carriedFrom, dayDate, true)}
                </span>
              )}
              <DurationField
                value={item.estimateMinutes}
                onCommit={(m) => actions.updateTomorrow(item.id, { estimateMinutes: m })}
                readOnly={readOnly}
                placeholder="Est."
                aria-label={`Estimate for ${item.title}`}
                className="h-6 w-16 text-xs text-muted-foreground"
              />
              {!readOnly && (
                <Button
                  size="icon-xs"
                  variant="ghost"
                  aria-label={`Remove ${item.title}`}
                  onClick={() => actions.removeTomorrow(item.id)}
                  className="size-6 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                >
                  <X />
                </Button>
              )}
            </motion.li>
          ))}
        </AnimatePresence>
      </ol>
      {!readOnly && <AddTomorrowRow onAdd={actions.addTomorrow} empty={items.length === 0} />}
      {readOnly && items.length === 0 && <p className="text-[13px] text-subtle-foreground">Nothing planned.</p>}
    </>
  );
}

/** Rail card: the next day's list, so it can be filled in during the day, not only at wrap-up. */
export function TomorrowCard({
  label,
  dayDate,
  items,
  readOnly,
  actions,
}: {
  /** "Tomorrow", or the next day's name when looking at a past day. */
  label: string;
  dayDate: string;
  items: TomorrowItem[];
  readOnly?: boolean;
  actions: TomorrowActions;
}) {
  if (readOnly && items.length === 0) return null;
  const minutes = items.reduce((a, t) => a + (t.estimateMinutes ?? 0), 0);

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <Sunrise />
          {label}
        </CardTitle>
        {items.length > 0 && (
          <CardAction className="tabular text-xs text-muted-foreground">
            {items.length}
            {minutes > 0 ? ` · ${formatDuration(minutes)}` : ""}
          </CardAction>
        )}
      </CardHeader>
      <Well className="space-y-1 px-3 py-2.5">
        <TomorrowList items={items} dayDate={dayDate} readOnly={readOnly} actions={actions} />
      </Well>
    </Card>
  );
}

function AddTomorrowRow({ onAdd, empty }: { onAdd: TrackerDayActions["addTomorrow"]; empty: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState("");
  const submit = () => {
    const t = title.trim();
    if (!t) return;
    onAdd({ title: t, estimateMinutes: null });
    setTitle("");
    ref.current?.focus();
  };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="flex items-center gap-2"
    >
      <Plus className="ml-1 size-3.5 shrink-0 text-subtle-foreground" aria-hidden />
      <input
        ref={ref}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && setTitle("")}
        maxLength={MAX_TRACKER_TITLE_LENGTH}
        placeholder={empty ? "What's first tomorrow?" : "Add another…"}
        aria-label="Add a task for tomorrow"
        className="h-7 min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-subtle-foreground"
      />
      {title.trim() && (
        <Button type="submit" size="icon-xs" variant="ghost" aria-label="Add" className="size-6">
          <CornerDownLeft />
        </Button>
      )}
    </form>
  );
}
