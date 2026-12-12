"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Archive, ArrowUp, ChevronDown, CornerDownLeft, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardFooter, CardHeader, CardTitle, Well } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { formatDuration } from "@/lib/duration";
import { listItem } from "@/lib/motion";
import { daysBetween, splitTitleTime } from "@/lib/tracker";
import { cn } from "@/lib/utils";
import { MAX_TRACKER_TITLE_LENGTH, type BacklogItem, type TrackerBacklogActions } from "@/types/tracker";
import { DurationField, InlineText } from "./fields";

const STORAGE_KEY = "clockeden.backlogOpen";
/** From this age on, the chip turns amber: it has waited a while. */
const OLD_DAYS = 7;

/**
 * Tasks with no day yet, under Done on every day. Tick a few and add them to
 * the open day (or its Tomorrow list); each shows how long it has waited.
 * Collapsed to its count by default; the choice is remembered.
 */
export function BacklogCard({
  items,
  today,
  dayLabel,
  nextDayLabel,
  canAddToDay,
  canAddToTomorrow,
  readOnly,
  actions,
}: {
  items: BacklogItem[];
  /** The age chips count from the user's today. */
  today: string;
  /** "today", or the open day's name. */
  dayLabel: string;
  /** "Tomorrow", or the next day's name. */
  nextDayLabel: string;
  /** False when the open day is closed or not being edited: only its Tomorrow list takes items. */
  canAddToDay: boolean;
  /** False while the open day is only being viewed (its Tomorrow list is locked too). */
  canAddToTomorrow: boolean;
  readOnly?: boolean;
  actions: TrackerBacklogActions;
}) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  useEffect(() => {
    const id = setTimeout(() => {
      try {
        if (window.localStorage.getItem(STORAGE_KEY) === "1") setOpen(true);
      } catch {
        // Storage may be blocked.
      }
    }, 0);
    return () => clearTimeout(id);
  }, []);

  const toggleOpen = () => {
    const next = !open;
    setOpen(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
    } catch {
      // Storage may be blocked.
    }
  };

  // Only ids still in the list count (an item can leave through Undo or another tab).
  const picked = items.filter((i) => selected.has(i.id));
  const pickedMinutes = picked.reduce((s, i) => s + (i.estimateMinutes ?? 0), 0);
  const totalMinutes = items.reduce((s, i) => s + (i.estimateMinutes ?? 0), 0);
  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const pull = (to: "day" | "tomorrow") => {
    actions.pull(
      picked.map((i) => i.id),
      to
    );
    setSelected(new Set());
  };
  const next = nextDayLabel === "Tomorrow" ? "tomorrow" : nextDayLabel;

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <button
            type="button"
            onClick={toggleOpen}
            aria-expanded={open}
            className="-m-1 flex items-center gap-2 rounded-md p-1 outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
          >
            <Archive />
            Backlog
            <span className="tabular text-xs font-normal text-muted-foreground">{items.length}</span>
            <ChevronDown
              className={cn("size-3.5 text-subtle-foreground transition-transform duration-200", !open && "-rotate-90")}
              aria-hidden
            />
          </button>
        </CardTitle>
        {totalMinutes > 0 && (
          <CardAction className="tabular text-xs text-muted-foreground">{formatDuration(totalMinutes)} estimated</CardAction>
        )}
      </CardHeader>

      {open && (
        <>
          <Well className="px-2 py-1.5">
            <ol>
              <AnimatePresence initial={false}>
                {items.map((item) => {
                  const age = Math.max(0, daysBetween(item.addedOn, today));
                  const on = selected.has(item.id);
                  return (
                    <motion.li
                      key={item.id}
                      layout="position"
                      variants={listItem}
                      initial="hidden"
                      animate="show"
                      exit="exit"
                      className={cn(
                        "group flex items-start gap-2.5 rounded-lg px-2 py-1 transition-colors",
                        on ? "bg-brand-soft/60" : "hover:bg-card/70 dark:hover:bg-surface-3/40"
                      )}
                    >
                      <Checkbox
                        checked={on}
                        disabled={readOnly}
                        onCheckedChange={() => toggle(item.id)}
                        aria-label={`Select ${item.title}`}
                        className="mt-[7px] data-[state=checked]:border-brand data-[state=checked]:bg-brand data-[state=checked]:text-brand-foreground dark:data-[state=checked]:bg-brand"
                      />
                      <div className="flex min-w-0 flex-1 items-start gap-2 py-[3px]">
                        <span className="min-w-0 flex-1">
                          <InlineText
                            value={item.title}
                            onCommit={(title) => actions.update(item.id, { title })}
                            wrap
                            required
                            readOnly={readOnly}
                            maxLength={MAX_TRACKER_TITLE_LENGTH}
                            aria-label="Backlog task"
                            className="text-[13px] leading-[19px] text-foreground"
                          />
                        </span>
                        <span
                          title={age === 0 ? "Added today" : `In the backlog for ${age} day${age === 1 ? "" : "s"}`}
                          className={cn(
                            "tabular mt-0.5 shrink-0 rounded-full px-1.5 py-px text-[11px]",
                            age >= OLD_DAYS ? "bg-warning-soft text-warning" : "bg-surface-3 text-muted-foreground"
                          )}
                        >
                          {age === 0 ? "new" : `${age}d`}
                        </span>
                      </div>
                      <DurationField
                        value={item.estimateMinutes}
                        onCommit={(m) => actions.update(item.id, { estimateMinutes: m })}
                        readOnly={readOnly}
                        placeholder="Est."
                        aria-label={`Estimate for ${item.title}`}
                        className="mt-[3px] h-6 w-16 text-xs text-muted-foreground"
                      />
                      {!readOnly && (
                        <Button
                          size="icon-xs"
                          variant="ghost"
                          aria-label={`Remove ${item.title}`}
                          onClick={() => actions.remove(item.id)}
                          className="mt-[3px] size-6 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                        >
                          <X />
                        </Button>
                      )}
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </ol>
            {items.length === 0 && (
              <p className="px-2 py-2 text-[13px] text-subtle-foreground">
                Nothing waiting. Park tasks here that don&apos;t belong to a day yet.
              </p>
            )}
            {!readOnly && <AddBacklogRow onAdd={actions.add} />}
          </Well>

          {items.length > 0 && (
            <CardFooter className="flex flex-wrap items-center gap-2 px-2.5 pt-1 pb-1.5">
              <p className="min-w-[10rem] flex-1 text-[13px] text-muted-foreground">
                {picked.length > 0 ? (
                  <>
                    <span className="tabular text-foreground">{picked.length}</span> selected
                    {pickedMinutes > 0 && <span className="tabular"> · {formatDuration(pickedMinutes)}</span>}
                  </>
                ) : (
                  "Tick tasks to pull them into a day."
                )}
              </p>
              <Button variant="outline" size="sm" disabled={readOnly || !canAddToTomorrow || picked.length === 0} onClick={() => pull("tomorrow")}>
                Add to {next}
              </Button>
              <Button
                size="sm"
                disabled={readOnly || !canAddToDay || picked.length === 0}
                title={canAddToDay ? undefined : "This day's tasks are locked. Reopen or edit it to add tasks."}
                onClick={() => pull("day")}
              >
                <ArrowUp />
                Add to {dayLabel}
              </Button>
            </CardFooter>
          )}
        </>
      )}
    </Card>
  );
}

/** "Add to backlog…": a time at the end of the title becomes the estimate, as in Up next. */
function AddBacklogRow({ onAdd }: { onAdd: TrackerBacklogActions["add"] }) {
  const ref = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState("");
  const fromTitle = splitTitleTime(title);
  const submit = () => {
    const t = title.trim();
    if (!t) return;
    const split = splitTitleTime(t);
    onAdd(split ? { title: split.title, estimateMinutes: split.minutes } : { title: t, estimateMinutes: null });
    setTitle("");
    ref.current?.focus();
  };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="mt-1 flex items-center gap-2 rounded-lg border border-dashed border-border-strong/60 px-2 py-1 transition-colors focus-within:border-solid focus-within:border-border-strong"
    >
      <Plus className="size-3.5 shrink-0 text-subtle-foreground" aria-hidden />
      <input
        ref={ref}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && setTitle("")}
        maxLength={MAX_TRACKER_TITLE_LENGTH}
        placeholder="Add to backlog… e.g. Set up tests 2h"
        aria-label="Add a task to the backlog"
        className="h-7 min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-subtle-foreground"
      />
      {fromTitle && (
        <span className="tabular shrink-0 text-xs text-brand">est {formatDuration(fromTitle.minutes)}</span>
      )}
      {title.trim() && (
        <Button type="submit" size="icon-xs" variant="ghost" aria-label="Add" className="size-6">
          <CornerDownLeft />
        </Button>
      )}
    </form>
  );
}
