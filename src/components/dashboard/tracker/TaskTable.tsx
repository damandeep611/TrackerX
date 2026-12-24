"use client";

import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { AnimatePresence, motion, Reorder, useDragControls, useReducedMotion } from "motion/react";
import {
  Archive,
  ArrowDown,
  ArrowUp,
  ArrowUpToLine,
  Blocks,
  Check,
  ChevronDown,
  CornerDownLeft,
  GripVertical,
  ListChecks,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Target,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardHeader, CardTitle, Well } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatClock, type DayPlan, type DialMode } from "@/lib/day-clock";
import { formatDuration } from "@/lib/duration";
import { duration, ease, spring } from "@/lib/motion";
import { blockLadder, daysAgoLabel, formatShortDate, splitTitleTime } from "@/lib/tracker";
import { cn } from "@/lib/utils";
import {
  BLOCK_PRESETS,
  MAX_TRACKER_TASK_MINUTES,
  MAX_TRACKER_TITLE_LENGTH,
  type SkillLink,
  type TrackerDayActions,
  type TrackerTask,
} from "@/types/tracker";
import { BlockChips, ladderPreview } from "./BlockChips";
import { DONE_PANEL_SHIFT, DonePanel, DrawnCheck, doneSuggestion, StrikeLine, useSettle } from "./DonePanel";
import { DurationField, InlineText } from "./fields";
import { SkillChip, SkillLinkItems, useSkillOptions } from "./SkillLink";
import { pointsAt, useIsTaskFocused } from "./task-focus";
import { TaskTicks } from "./Ticks";
import { TimeCell } from "./TimeCell";
import { useRowGlide } from "./useRowGlide";

/**
 * Columns: when (or # / grip) · check · task · time · actions. With start times
 * the first column stays on phones too; without them it's the number, from `sm` up.
 * The actions column holds ⋯, or ▶ + ⋯ when tasks can be started from the list.
 * Every cell centres on the first 28px line (h-7) so the row reads as one line.
 */
const GRID = "grid items-start gap-x-2 sm:gap-x-3";
const GRID_NUMBERED = cn(GRID, "grid-cols-[1.25rem_minmax(0,1fr)_auto_1.75rem]");
const GRID_ONE_ACTION = cn(GRID_NUMBERED, "sm:grid-cols-[1.5rem_1.25rem_minmax(0,1fr)_auto_1.75rem]");
const GRID_TWO_ACTIONS = cn(GRID_NUMBERED, "sm:grid-cols-[1.5rem_1.25rem_minmax(0,1fr)_auto_3.625rem]");
const GRID_TIMED = cn(
  GRID,
  "grid-cols-[2.5rem_1.25rem_minmax(0,1fr)_auto_1.75rem] sm:grid-cols-[3.9rem_1.25rem_minmax(0,1fr)_auto_3.625rem]"
);

/** Row actions show on hover/focus where there is hover, and always on touch. */
const REVEAL_ON_HOVER = cn(
  "transition-[opacity,translate,background-color,color] duration-150 ease-out",
  "[@media(hover:hover)]:translate-x-1 [@media(hover:hover)]:opacity-0",
  "[@media(hover:hover)]:group-hover:translate-x-0 [@media(hover:hover)]:group-hover:opacity-100",
  "[@media(hover:hover)]:group-focus-within:translate-x-0 [@media(hover:hover)]:group-focus-within:opacity-100",
  "data-[state=open]:translate-x-0 data-[state=open]:opacity-100"
);

const ADD_PLUS =
  "size-3.5 transition-[rotate,color] duration-200 ease-out group-focus-within/add:rotate-90 group-focus-within/add:text-brand";

/** A row leaving its list folds up. */
const ROW_EXIT = { opacity: 0, height: 0, transition: { duration: 0.26, ease: [0.4, 0, 0.2, 1] as const } };

/**
 * The day's tasks, in your order. Edit any cell in place, drag the number
 * (or Alt+↑/↓) to reorder, tick to finish: finished rows stay where they are,
 * just quieter.
 */
export function TaskTable({
  tasks,
  readOnly,
  actions,
  autoFocusAdd,
  title = "Tasks",
  showAdd = true,
  reorderable = true,
  collapsible = false,
  defaultCollapsed = false,
  headerRight,
  emptyText = "No tasks were planned this day.",
  dayDate,
  onMakeCurrent,
  current = null,
  onReleaseCurrent,
  fitMarker,
  schedule = null,
  footer,
  logRoom = null,
  bare = false,
}: {
  tasks: TrackerTask[];
  readOnly?: boolean;
  actions: Pick<TrackerDayActions, "addTask" | "updateTask" | "deleteTask" | "reorderTasks" | "completeTask"> &
    Partial<Pick<TrackerDayActions, "moveToBacklog">>;
  /** Focus "Add a task" on mount (the sidebar's N shortcut). */
  autoFocusAdd?: boolean;
  title?: string;
  showAdd?: boolean;
  reorderable?: boolean;
  collapsible?: boolean;
  defaultCollapsed?: boolean;
  headerRight?: ReactNode;
  emptyText?: string;
  /** The day shown; carried tasks count "added N days ago" from it. */
  dayDate?: string;
  onMakeCurrent?: (taskId: string) => void;
  /** The task you're on: pinned above the list with a live dot and quick-add buttons. */
  current?: TrackerTask | null;
  onReleaseCurrent?: () => void;
  /** Up next on today: the first `count` tasks fit before the window ends; `label` goes on the line after them. */
  fitMarker?: { count: number; label: string } | null;
  /**
   * Today with start times on: when each task would start, and the window's end between them.
   * No plan until the browser's clock is known; the column is there already, so nothing moves.
   */
  schedule?: { plan: DayPlan | null; mode: DialMode } | null;
  /** Shown under the list, also while collapsed (the Done card holds Wrap up). */
  footer?: ReactNode;
  /** Minutes the day can still take (`dayLogRoom`), for the done panel; null = not known. */
  logRoom?: number | null;
  /** Inside another card (the Today tabs): no card, no header, never collapsed. */
  bare?: boolean;
}) {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const done = tasks.filter((t) => t.done).length;
  const twoActions = !readOnly && !!onMakeCurrent;
  const timed = schedule !== null;
  const grid = timed ? GRID_TIMED : twoActions ? GRID_TWO_ACTIONS : GRID_ONE_ACTION;

  const move = (id: string, by: -1 | 1) => {
    if (!reorderable) return;
    const i = tasks.findIndex((t) => t.id === id);
    const j = i + by;
    if (i < 0 || j < 0 || j >= tasks.length) return;
    const ids = tasks.map((t) => t.id);
    [ids[i], ids[j]] = [ids[j], ids[i]];
    actions.reorderTasks(ids);
  };

  const rightContent =
    headerRight !== undefined ? (
      headerRight
    ) : tasks.length > 0 ? (
      <span className="text-xs text-muted-foreground">
        <span className="tabular text-foreground">{done}</span>&nbsp;of&nbsp;
        <span className="tabular">{tasks.length}</span>&nbsp;done
      </span>
    ) : null;

  // A hairline after the tasks that fit today (before the first row when none do).
  const fitLine = !timed && fitMarker && tasks.length > 0 && (
    <div
      key="fit-line"
      role="note"
      className="flex items-center gap-2 px-2 py-1 text-[11px] text-subtle-foreground"
    >
      <span aria-hidden className="h-px flex-1 border-t border-dashed border-border-strong" />
      <span className="tabular shrink-0">{fitMarker.label}</span>
      <span aria-hidden className="h-px w-6 border-t border-dashed border-border-strong" />
    </div>
  );

  // With start times: the window's end sits before the first task that would start after it.
  const plan = schedule?.plan ?? null;
  const planned = new Map(plan?.items.map((i) => [i.id, i]));
  const windowEnd = plan?.windowEnd ?? null;
  const firstLate =
    windowEnd === null ? -1 : tasks.findIndex((t) => (planned.get(t.id)?.earliest ?? 0) >= windowEnd);
  const endLine = schedule && windowEnd !== null && tasks.length > 0 && (
    <div key="window-end" role="note" className={cn(grid, "items-center px-2 py-1.5 text-xs", firstLate < 0 ? "text-muted-foreground" : "text-warning")}>
      <ClockText minute={windowEnd} mode={schedule.mode} className="text-right" />
      <span aria-hidden className="mx-auto size-2 rotate-45 rounded-[2px] bg-current" />
      <span>Your window ends</span>
    </div>
  );
  const startOf = (id: string) =>
    schedule
      ? {
          known: plan !== null,
          at: planned.get(id)?.at ?? null,
          minutes: planned.get(id)?.minutes ?? 0,
          late: windowEnd !== null && (planned.get(id)?.earliest ?? 0) >= windowEnd,
          mode: schedule.mode,
        }
      : null;

  const rows = (
    <AnimatePresence initial={false}>
      {fitMarker?.count === 0 && fitLine}
      {tasks.flatMap((task, i) => [
        i === firstLate ? endLine : null,
        <TaskRow
          key={task.id}
          task={task}
          index={i}
          inFit={!timed && !!fitMarker && i < fitMarker.count}
          start={startOf(task.id)}
          tail={i < tasks.length - 1 || (windowEnd !== null && firstLate < 0)}
          count={tasks.length}
          grid={grid}
          dayDate={dayDate}
          readOnly={readOnly}
          reorderable={reorderable}
          logRoom={logRoom}
          onUpdate={(patch) => actions.updateTask(task.id, patch)}
          onComplete={(minutes) => actions.completeTask(task.id, minutes)}
          onDelete={() => actions.deleteTask(task.id)}
          onToBacklog={actions.moveToBacklog && !task.done ? () => actions.moveToBacklog?.(task.id) : undefined}
          onMove={(by) => move(task.id, by)}
          onMakeCurrent={onMakeCurrent ? () => onMakeCurrent(task.id) : undefined}
        />,
        fitMarker && fitMarker.count > 0 && i === fitMarker.count - 1 ? fitLine : null,
      ])}
      {firstLate < 0 && endLine}
    </AnimatePresence>
  );

  // The task you're on sits above the list; a new key per task so switching folds one out and the next in.
  const pinned = (
    <AnimatePresence initial={false}>
      {current && (
        <TaskRow
          key={`current-${current.id}`}
          task={current}
          index={0}
          count={1}
          grid={grid}
          dayDate={dayDate}
          readOnly={readOnly}
          reorderable={false}
          logRoom={logRoom}
          start={startOf(current.id)}
          tail={tasks.length > 0}
          isCurrent
          onRelease={onReleaseCurrent}
          onUpdate={(patch) => actions.updateTask(current.id, patch)}
          onComplete={(minutes) => actions.completeTask(current.id, minutes)}
          onDelete={() => actions.deleteTask(current.id)}
          onToBacklog={actions.moveToBacklog ? () => actions.moveToBacklog?.(current.id) : undefined}
          onMove={() => {}}
        />
      )}
    </AnimatePresence>
  );
  const isEmpty = tasks.length === 0 && !current;

  const content = (
        <>
          <Well className="p-1.5">
            {pinned}
            {reorderable ? (
              <Reorder.Group
                as="div"
                axis="y"
                values={tasks}
                onReorder={(next: TrackerTask[]) => actions.reorderTasks(next.map((t) => t.id))}
                className="space-y-px"
              >
                {rows}
              </Reorder.Group>
            ) : (
              <div className="space-y-px">{rows}</div>
            )}

            {!readOnly && showAdd && (
              <AddTaskRow onAdd={actions.addTask} first={isEmpty} autoFocus={autoFocusAdd} />
            )}
            {(readOnly || !showAdd) && isEmpty && (
              <p className="px-3 py-6 text-center text-sm text-muted-foreground">{emptyText}</p>
            )}
          </Well>

          {!readOnly && reorderable && tasks.length > 1 && (
            <p className="hidden px-3 text-[11px] text-subtle-foreground dark:text-muted-foreground/80 sm:block">
              Click a title or time to edit it. Drag the {timed ? "start time" : "number"} or press <kbd>Alt</kbd>+
              <kbd>↑</kbd>/<kbd>↓</kbd> to reorder.
            </p>
          )}
        </>
  );

  if (bare) {
    return (
      <>
        {content}
        {footer}
      </>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <ListChecks />
          {title}
        </CardTitle>
        {(rightContent || collapsible) && (
          <CardAction>
            {collapsible ? (
              <button
                type="button"
                aria-expanded={!collapsed}
                onClick={() => setCollapsed((c) => !c)}
                className="flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-xs text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring"
              >
                {rightContent}
                <ChevronDown
                  className={cn("size-3.5 transition-transform", collapsed && "-rotate-90")}
                  aria-hidden
                />
              </button>
            ) : (
              rightContent
            )}
          </CardAction>
        )}
      </CardHeader>

      {!collapsed && content}
      {footer}
    </Card>
  );
}

function TaskRow({
  task,
  index,
  inFit = false,
  start,
  tail,
  count,
  grid,
  dayDate,
  readOnly,
  reorderable,
  logRoom,
  onUpdate,
  onComplete,
  onDelete,
  onToBacklog,
  onMove,
  onMakeCurrent,
  isCurrent = false,
  onRelease,
}: {
  task: TrackerTask;
  index: number;
  /** Part of the run that fits today: a faint bracket line on the left. */
  inFit?: boolean;
  /** Start times on: when it would start (null = depends on a task with no estimate) and the time still on it. */
  start: { known: boolean; at: number | null; minutes: number; late: boolean; mode: DialMode } | null;
  /** Something follows it: the line between start times runs on to the next row. */
  tail: boolean;
  count: number;
  grid: string;
  dayDate?: string;
  readOnly?: boolean;
  reorderable: boolean;
  logRoom: number | null;
  onUpdate: (patch: Partial<TrackerTask>) => void;
  onComplete: (minutes: number) => void;
  onDelete: () => void;
  /** Open tasks in Up next: leave the day for the backlog. */
  onToBacklog?: () => void;
  onMove: (by: -1 | 1) => void;
  onMakeCurrent?: () => void;
  /** The pinned "now" row: live dot, brand edge, quick-add strip, ⏸ instead of ▶. */
  isCurrent?: boolean;
  onRelease?: () => void;
}) {
  const controls = useDragControls();
  const [dragging, setDragging] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  // Tick and settle: the check draws and the title strikes through, then the row moves to Done.
  const { settlingId, settle } = useSettle(onComplete);
  const settling = settlingId === task.id;

  // Ticking an open task opens the done panel (unless there's nothing left to log); unticking is direct.
  const toggleDone = () => {
    if (settling) return;
    if (task.done) onUpdate({ done: false });
    else if (doneSuggestion(task) === 0) settle(task.id, 0);
    else setPanelOpen((o) => !o);
  };
  const lit = useIsTaskFocused(task.id);

  // Starting or pausing a task: the new row glides in from where the old one was.
  const rowRef = useRef<HTMLDivElement>(null);
  const glide = useRowGlide(rowRef, task.id);
  const makeCurrent = onMakeCurrent && (() => {
    glide();
    onMakeCurrent();
  });
  const release = onRelease && (() => {
    glide();
    onRelease();
  });

  const showBlocks = !!task.blockSize && !task.done && !settling;
  const linesUnder = (showBlocks ? 1 : 0) + (isCurrent && !task.done ? 1 : 0);
  /** Blocks and the current row's strip run under the title to the row's end. */
  const underTitle = start ? "col-start-3 -col-end-1" : "col-start-2 -col-end-1 sm:col-start-3";

  // Blocks follow the estimate; with none yet, one full ladder becomes the estimate.
  const setBlocks = (preset: number | null) =>
    onUpdate(
      preset === null || task.estimateMinutes
        ? { blockSize: preset }
        : { blockSize: preset, estimateMinutes: blockLadder(preset, null).reduce((s, m) => s + m, 0) }
    );

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (readOnly || !reorderable || !e.altKey) return;
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      onMove(e.key === "ArrowUp" ? -1 : 1);
      // Keep focus on the same field after the row moves.
      const el = e.target as HTMLElement;
      requestAnimationFrame(() => el.focus());
    }
  };

  const fitEdge = isCurrent ? (
    // The current row's brand edge grows in from the middle.
    <motion.span
      aria-hidden
      className="pointer-events-none absolute inset-y-1 left-0 w-0.5 rounded-full bg-brand"
      initial={{ scaleY: 0 }}
      animate={{ scaleY: 1 }}
      transition={{ duration: 0.35, delay: 0.1, ease: ease.out }}
    />
  ) : inFit && (
    <span aria-hidden className="pointer-events-none absolute inset-y-0.5 left-0 w-0.5 rounded-full bg-brand/35" />
  );

  const rowClassName = cn(
    "group relative rounded-lg px-2 py-1.5 transition-[background-color,box-shadow] duration-150",
    "hover:bg-card/70 focus-within:bg-card/70 dark:hover:bg-surface-3/40 dark:focus-within:bg-surface-3/40",
    lit && !isCurrent && "bg-card/70 dark:bg-surface-3/40",
    isCurrent && "mb-1 bg-brand-soft hover:bg-brand-soft focus-within:bg-brand-soft dark:hover:bg-brand-soft dark:focus-within:bg-brand-soft",
    dragging && "z-10 bg-card shadow-raised ring-1 ring-border-strong dark:bg-surface-3"
  );

  const rowContent = (
    <div
      className={cn(grid, "gap-y-1")}
      // Longer tasks stand a little taller, so the list reads like the day.
      style={start && !isCurrent ? { minHeight: 28 + Math.min(start.minutes, 150) * 0.25 } : undefined}
    >
      {/* Number; becomes the drag handle on hover. */}
      {reorderable ? (
        <button
          type="button"
          tabIndex={-1}
          disabled={readOnly}
          onPointerDown={(e) => {
            if (readOnly) return;
            e.preventDefault();
            controls.start(e);
          }}
          aria-label={`Drag to reorder ${task.title}`}
          className={cn(
            "relative h-7 shrink-0 items-center rounded-md outline-none",
            start ? "flex w-full justify-end" : "hidden w-6 justify-center text-subtle-foreground sm:flex",
            "group/grip",
            !readOnly && "cursor-grab touch-none hover:bg-surface-3 active:cursor-grabbing"
          )}
        >
          <span
            className={cn(
              "tabular text-xs transition-opacity",
              // The start time stays readable until you're on it; a plain number gives way sooner.
              !readOnly && (start ? "group-hover/grip:opacity-0" : "group-hover:opacity-0"),
              task.done && "opacity-60"
            )}
          >
            {start ? <StartTime start={start} /> : index + 1}
          </span>
          {!readOnly && (
            <GripVertical
              className={cn(
                "absolute size-3.5 opacity-0 transition-opacity",
                start ? "right-1.5 group-hover/grip:opacity-100" : "group-hover:opacity-100"
              )}
            />
          )}
        </button>
      ) : isCurrent ? (
        <span
          title="In progress"
          className={cn("h-7 items-center", start ? "flex justify-end gap-2" : "hidden w-6 justify-center sm:flex")}
        >
          <LiveDot />
          {start && <span className="tabular text-xs font-medium text-brand">now</span>}
        </span>
      ) : (
        <span
          aria-hidden
          className={cn(
            "tabular hidden h-7 w-6 shrink-0 items-center justify-center text-xs text-subtle-foreground sm:flex",
            task.done && "opacity-60"
          )}
        >
          {index + 1}
        </span>
      )}

        <span
          className="relative flex justify-center self-stretch"
          // Down past the blocks and the current row's strip, so the line reaches the next task.
          style={start && linesUnder > 0 ? { gridRow: `1 / span ${linesUnder + 1}`, gridColumn: 2 } : undefined}
        >
          {start && tail && (
            <span
              aria-hidden
              className={cn(
                "absolute top-[25px] left-1/2 w-px -translate-x-1/2",
                isCurrent ? "-bottom-[13px] bg-brand/70" : "-bottom-[10px] bg-border-strong"
              )}
            />
          )}
          <DoneToggle
            done={task.done || settling}
            disabled={readOnly}
            title={task.title}
            triggerId={task.id}
            onToggle={toggleDone}
          />
        </span>

        {/* Title (wraps when long), then a quiet line with the skill and how old it is. */}
        <motion.div
          className="min-w-0"
          animate={{ opacity: task.done ? 0.6 : 1 }}
          transition={{ duration: duration.slow, ease: ease.out }}
        >
          <div className="flex min-h-7 min-w-0 items-start gap-1.5 py-[3px]">
            {isCurrent && !start && (
              <span className="flex h-[21px] items-center sm:hidden">
                <LiveDot />
              </span>
            )}
            <span className="relative min-w-0 flex-1">
              <InlineText
                value={task.title}
                onCommit={(title) => onUpdate({ title })}
                wrap
                required
                readOnly={readOnly}
                maxLength={MAX_TRACKER_TITLE_LENGTH}
                aria-label="Task"
                className={cn(
                  "text-sm leading-[19px] font-medium text-foreground transition-colors duration-300",
                  (task.done || settling) && "text-muted-foreground"
                )}
              />
              {settling && <StrikeLine />}
            </span>
            {!task.skillId && (
              <SkillChip
                value={task}
                onChange={onUpdate}
                readOnly={readOnly}
                showEmpty={!task.done}
                title={task.title}
                emptyClassName={cn(REVEAL_ON_HOVER, "mt-px hidden sm:inline-flex")}
              />
            )}
          </div>
          {(task.skillId || task.carriedFrom) && (
            <div className="flex flex-wrap items-center gap-x-3 pb-0.5 text-xs text-muted-foreground">
              {task.skillId && (
                <SkillChip
                  value={task}
                  onChange={onUpdate}
                  readOnly={readOnly}
                  title={task.title}
                  className="max-w-full bg-transparent px-0 text-xs"
                />
              )}
              {task.carriedFrom && (
                <span title={`Carried over · first planned ${formatShortDate(task.carriedFrom)}`}>
                  from {dayDate ? daysAgoLabel(task.carriedFrom, dayDate) : formatShortDate(task.carriedFrom)}
                </span>
              )}
            </div>
          )}
        </motion.div>

        <div className={cn(task.done && "opacity-70")}>
          <TimeCell task={task} readOnly={readOnly} onUpdate={onUpdate} />
        </div>

        {!readOnly && (
          <div className="flex h-7 items-center justify-end gap-0.5">
            {isCurrent && onRelease ? (
              <Button
                type="button"
                size="icon-xs"
                variant="ghost"
                aria-label={`Stop working on ${task.title}`}
                title="Back to Up next"
                onClick={release}
                // Phones: in the ⋯ menu, so the title keeps its room.
                className="text-brand hover:text-brand max-sm:hidden"
              >
                <Pause className="size-3.5" fill="currentColor" aria-hidden />
              </Button>
            ) : (
              onMakeCurrent && (
                <Button
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  aria-label={`Start ${task.title}`}
                  title="Start: pin it on top"
                  onClick={makeCurrent}
                  className={cn(REVEAL_ON_HOVER, "hover:text-brand max-sm:hidden")}
                >
                  <Play className="size-3.5" aria-hidden />
                </Button>
              )
            )}
            <RowMenu
              task={task}
              reorderable={reorderable}
              canUp={index > 0}
              canDown={index < count - 1}
              onToggle={toggleDone}
              onMove={onMove}
              onMakeCurrent={makeCurrent}
              onRelease={isCurrent ? release : undefined}
              onToBacklog={onToBacklog}
              onBlocks={task.done ? undefined : setBlocks}
              onLink={onUpdate}
              onDelete={onDelete}
            />
          </div>
        )}

        {showBlocks && (
          <div className={cn(underTitle, "pb-1")}>
            <BlockChips
              task={task}
              readOnly={readOnly}
              logRoom={logRoom}
              onLog={(m) =>
                onUpdate({ actualMinutes: Math.min(MAX_TRACKER_TASK_MINUTES, (task.actualMinutes ?? 0) + m) })
              }
              onFinish={(m) => settle(task.id, m)}
            />
          </div>
        )}
        {isCurrent && !task.done && (
          <NowStrip task={task} readOnly={readOnly} logRoom={logRoom} onUpdate={onUpdate} className={underTitle} />
        )}
    </div>
  );

  // While the done panel is open the row slides a little left and dims under it.
  const rowBody = (
    <>
      {/* A task that just landed in Done gets a short green wash (rows there on first render don't). */}
      {task.done && (
        <motion.span
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-lg bg-success-soft"
          initial={{ opacity: 1 }}
          animate={{ opacity: 0 }}
          transition={{ duration: 1.2, delay: 0.15, ease: "easeOut" }}
        />
      )}
      <div className={cn(panelOpen && "overflow-hidden")}>
        <motion.div
          animate={panelOpen ? { x: DONE_PANEL_SHIFT, opacity: 0.35 } : { x: 0, opacity: 1 }}
          transition={{ duration: 0.32, ease: ease.out }}
        >
          {rowContent}
        </motion.div>
      </div>
      <AnimatePresence>
        {panelOpen && !task.done && (
          <DonePanel
            key="done-panel"
            task={task}
            dayRoom={logRoom}
            className="top-0.5 h-9"
            onCancel={() => setPanelOpen(false)}
            onComplete={(m) => {
              setPanelOpen(false);
              settle(task.id, m);
            }}
          />
        )}
      </AnimatePresence>
    </>
  );

  if (!reorderable) {
    return (
      <motion.div
        ref={rowRef}
        {...pointsAt(task.id)}
        onKeyDown={onKeyDown}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0, transition: { duration: duration.base, ease: ease.out } }}
        exit={ROW_EXIT}
        className={rowClassName}
      >
        {fitEdge}
        {rowBody}
      </motion.div>
    );
  }

  return (
    <Reorder.Item
      as="div"
      ref={rowRef}
      {...pointsAt(task.id)}
      value={task}
      dragListener={false}
      dragControls={controls}
      onDragStart={() => setDragging(true)}
      onDragEnd={() => setDragging(false)}
      onKeyDown={onKeyDown}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0, transition: { duration: duration.base, ease: ease.out } }}
      exit={ROW_EXIT}
      className={rowClassName}
    >
      {fitEdge}
      {rowBody}
    </Reorder.Item>
  );
}

/** "2:05 pm"; phones drop the am/pm to save room. */
function ClockText({ minute, mode, className }: { minute: number; mode: DialMode; className?: string }) {
  const [time, period] = formatClock(minute, mode).split(" ");
  return (
    <span className={cn("tabular whitespace-nowrap", className)}>
      {time}
      {period && <span className="max-sm:hidden"> {period}</span>}
    </span>
  );
}

/** When a task would start; "later" once a task before it has no estimate. */
function StartTime({ start }: { start: { known: boolean; at: number | null; late: boolean; mode: DialMode } }) {
  const tone = start.late ? "text-warning" : "text-muted-foreground";
  if (!start.known) return null;
  if (start.at === null) {
    return (
      <span className={tone} title="A task before it has no estimate, so its start isn't known.">
        later
      </span>
    );
  }
  return <ClockText minute={start.at} mode={start.mode} className={tone} />;
}

/** "In progress": a brand dot with a slow ring that breathes out (still with reduced motion). */
function LiveDot() {
  const reduce = useReducedMotion();
  return (
    <span className="relative flex size-2" aria-hidden>
      {!reduce && (
        <motion.span
          className="absolute inset-0 rounded-full bg-brand"
          initial={{ scale: 1, opacity: 0.45 }}
          animate={{ scale: 2.6, opacity: 0 }}
          transition={{ duration: 1.8, repeat: Infinity, ease: "easeOut" }}
        />
      )}
      <span className="relative size-2 rounded-full bg-brand" />
    </span>
  );
}

const QUICK_ADD = [
  { label: "+15m", minutes: 15 },
  { label: "+30m", minutes: 30 },
  { label: "+1h", minutes: 60 },
];

/**
 * Under the current row: its time as ticks, and quick-add buttons. It unfolds
 * when a task becomes current; time added floats up from the button, the row's
 * number rolls and the new ticks light one after another.
 */
function NowStrip({
  task,
  readOnly,
  logRoom,
  onUpdate,
  className,
}: {
  task: TrackerTask;
  readOnly?: boolean;
  logRoom: number | null;
  onUpdate: (patch: Partial<TrackerTask>) => void;
  className?: string;
}) {
  // Key restarts the float on each press.
  const [float, setFloat] = useState<{ key: number; index: number } | null>(null);
  const actual = task.actualMinutes ?? 0;
  const estimate = task.estimateMinutes ?? 0;
  return (
    <motion.div
      // Clips while it unfolds; the padding leaves the "+15m" room to float up.
      className={cn("-mt-3 overflow-hidden pt-3", className)}
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: "auto", opacity: 1 }}
      transition={{ duration: 0.3, delay: 0.12, ease: ease.out }}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pb-1">
        <TaskTicks
          actual={actual}
          estimate={estimate}
          label={`${task.title}: ${formatDuration(actual) || "0m"} logged${estimate > 0 ? ` of ${formatDuration(estimate)}` : ""}`}
        />
        {!readOnly && (
          <div className="ml-auto flex shrink-0 items-center gap-1 max-sm:ml-0">
            {QUICK_ADD.map((item, index) => {
              const full = logRoom !== null && item.minutes > logRoom;
              return (
                <span key={item.minutes} className="relative">
                  <Button
                    type="button"
                    size="xs"
                    variant="secondary"
                    disabled={full}
                    title={full ? "Doesn't fit in the day's logged time" : `Log ${item.label.slice(1)} on this task`}
                    className="tabular h-7 rounded-full px-3 enabled:active:scale-95"
                    onClick={() => {
                      onUpdate({ actualMinutes: Math.min(MAX_TRACKER_TASK_MINUTES, actual + item.minutes) });
                      setFloat({ key: Date.now(), index });
                    }}
                  >
                    {item.label}
                  </Button>
                  <AnimatePresence>
                    {float?.index === index && (
                      <motion.span
                        key={float.key}
                        aria-hidden
                        className="tabular pointer-events-none absolute -top-1 left-1/2 -translate-x-1/2 text-[11px] font-semibold text-brand"
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: [0, 1, 0], y: -16 }}
                        transition={{ duration: 0.75, ease: "easeOut" }}
                        onAnimationComplete={() => setFloat((f) => (f?.key === float.key ? null : f))}
                      >
                        {item.label}
                      </motion.span>
                    )}
                  </AnimatePresence>
                </span>
              );
            })}
          </div>
        )}
      </div>
    </motion.div>
  );
}

/** Round check. Fills with a small spring; the row itself just dims. */
function DoneToggle({
  done,
  disabled,
  title,
  triggerId,
  onToggle,
}: {
  done: boolean;
  disabled?: boolean;
  title: string;
  /** Marks the button so the done panel doesn't treat its click as "click outside". */
  triggerId?: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      data-done-trigger={triggerId}
      role="checkbox"
      aria-checked={done}
      aria-label={done ? `Mark “${title}” as not done` : `Mark “${title}” as done`}
      disabled={disabled}
      onClick={onToggle}
      className={cn(
        "group/check relative mt-[5px] flex size-[18px] shrink-0 items-center justify-center rounded-full border-[1.5px] outline-none transition-[background-color,border-color,transform] duration-200 focus-visible:ring-[3px] focus-visible:ring-ring enabled:active:scale-90",
        done
          ? "border-success bg-success text-white"
          : "border-muted-foreground/45 bg-transparent enabled:hover:border-success/70 enabled:hover:bg-success-soft",
        disabled && "cursor-default"
      )}
    >
      {/* Hover preview: a faint check says what a click will do. */}
      {!done && !disabled && (
        <Check
          aria-hidden
          className="size-3 text-success opacity-0 transition-opacity duration-150 [@media(hover:hover)]:group-hover/check:opacity-70"
          strokeWidth={3}
        />
      )}
      <AnimatePresence initial={false}>
        {done && (
          <motion.span
            key="check"
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1, transition: spring }}
            exit={{ scale: 0.5, opacity: 0, transition: { duration: duration.fast } }}
            className="absolute inset-0 flex items-center justify-center"
          >
            <DrawnCheck className="size-3" />
          </motion.span>
        )}
      </AnimatePresence>
    </button>
  );
}

function RowMenu({
  task,
  reorderable,
  canUp,
  canDown,
  onToggle,
  onMove,
  onMakeCurrent,
  onRelease,
  onToBacklog,
  onBlocks,
  onLink,
  onDelete,
}: {
  task: TrackerTask;
  reorderable: boolean;
  canUp: boolean;
  canDown: boolean;
  onToggle: () => void;
  onMove: (by: -1 | 1) => void;
  onMakeCurrent?: () => void;
  onRelease?: () => void;
  onToBacklog?: () => void;
  /** Open tasks: pick a block preset, or null to remove the blocks. */
  onBlocks?: (preset: number | null) => void;
  onLink: (link: SkillLink) => void;
  onDelete: () => void;
}) {
  const hasTime = (task.actualMinutes ?? 0) > 0;
  const hasSkills = useSkillOptions().length > 0;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          size="icon-xs"
          variant="ghost"
          aria-label={`More actions for ${task.title}`}
          className={REVEAL_ON_HOVER}
        >
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem onSelect={onToggle}>
          {task.done ? <RotateCcw /> : <Check />}
          {task.done ? "Mark as not done" : "Mark as done"}
        </DropdownMenuItem>
        {onMakeCurrent && (
          <DropdownMenuItem onSelect={onMakeCurrent}>
            <ArrowUpToLine />
            Start (pin on top)
          </DropdownMenuItem>
        )}
        {onRelease && (
          <DropdownMenuItem onSelect={onRelease}>
            <Pause />
            Back to Up next
          </DropdownMenuItem>
        )}
        {reorderable && (
          <>
            <DropdownMenuItem disabled={!canUp} onSelect={() => onMove(-1)}>
              <ArrowUp />
              Move up
              <DropdownMenuShortcut>Alt ↑</DropdownMenuShortcut>
            </DropdownMenuItem>
            <DropdownMenuItem disabled={!canDown} onSelect={() => onMove(1)}>
              <ArrowDown />
              Move down
              <DropdownMenuShortcut>Alt ↓</DropdownMenuShortcut>
            </DropdownMenuItem>
          </>
        )}
        {onBlocks && (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <Blocks />
              Break into blocks
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-64">
              <DropdownMenuLabel className="flex items-center justify-between text-xs font-normal text-muted-foreground">
                <span>Blocks drop by 10m</span>
                <span className="tabular">
                  {task.estimateMinutes ? `for ${formatDuration(task.estimateMinutes)}` : "no estimate yet"}
                </span>
              </DropdownMenuLabel>
              {BLOCK_PRESETS.map((p) => (
                <DropdownMenuItem key={p} onSelect={() => onBlocks(p)} className="items-start">
                  <span className="tabular w-10 shrink-0 font-medium">{p}/10</span>
                  <span className="tabular min-w-0 flex-1 text-[11.5px] break-words text-muted-foreground">
                    {ladderPreview(p, task.estimateMinutes)}
                  </span>
                  {task.blockSize === p && <Check className="mt-0.5 text-brand" aria-label="Chosen" />}
                </DropdownMenuItem>
              ))}
              {task.blockSize && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => onBlocks(null)}>Remove blocks</DropdownMenuItem>
                </>
              )}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        )}
        {hasSkills && (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <Target />
              Link to skill
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="max-h-80 w-52 overflow-y-auto">
              <SkillLinkItems value={task} onChange={onLink} />
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        )}
        <DropdownMenuSeparator />
        {onToBacklog && (
          <DropdownMenuItem
            disabled={hasTime}
            title={hasTime ? "It has logged time, so it stays on this day." : undefined}
            onSelect={onToBacklog}
          >
            <Archive />
            Move to backlog
          </DropdownMenuItem>
        )}
        <DropdownMenuItem variant="destructive" onSelect={onDelete}>
          <Trash2 />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * Last row: type a task, Tab to the estimate, Enter adds it and you keep typing.
 * A time at the end of the title ("Fix auth bug 1h30") becomes the estimate when
 * the estimate is empty; the estimate field previews it in brand as you type.
 */
export const ADD_TASK_INPUT_ID = "tracker-add-task";

const NO_LINK: SkillLink = { skillId: null, skillTag: null };

function AddTaskRow({
  onAdd,
  first,
  autoFocus,
}: {
  onAdd: TrackerDayActions["addTask"];
  first: boolean;
  autoFocus?: boolean;
}) {
  const titleRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState("");
  const [estimate, setEstimate] = useState<number | null>(null);
  const [link, setLink] = useState(NO_LINK);
  // Enter in the estimate commits and submits in the same tick, so read the latest value from a ref.
  const estimateRef = useRef<number | null>(null);
  // Remount the estimate field after each add so its text clears.
  const [round, setRound] = useState(0);

  // An estimate typed in its own field wins; the title then stays as typed.
  const fromTitle = estimate === null ? splitTitleTime(title) : null;

  const submit = () => {
    const t = title.trim();
    if (!t) return;
    const split = estimateRef.current === null ? splitTitleTime(t) : null;
    onAdd(
      split
        ? { title: split.title, estimateMinutes: split.minutes, ...link }
        : { title: t, estimateMinutes: estimateRef.current, ...link }
    );
    setTitle("");
    setEstimate(null);
    setLink(NO_LINK);
    estimateRef.current = null;
    setRound((r) => r + 1);
    titleRef.current?.focus();
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="group/add mt-1 flex items-center gap-3 border-t border-border/70 px-2.5 pt-1.5 pb-0.5"
    >
      {/* The + turns a quarter while you type. */}
      <Plus className={cn(ADD_PLUS, "size-4 shrink-0 text-muted-foreground")} aria-hidden />
      <span className="flex min-w-0 flex-1 items-center gap-2">
        <input
          ref={titleRef}
          id={ADD_TASK_INPUT_ID}
          autoFocus={autoFocus}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && setTitle("")}
          maxLength={MAX_TRACKER_TITLE_LENGTH}
          placeholder={first ? "What's the first thing today? Like Plan the week 30m" : "Add a task, like Fix auth bug 1h30"}
          aria-label="New task"
          className="h-9 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-subtle-foreground dark:placeholder:text-muted-foreground/80"
        />
        <SkillChip value={link} onChange={(l) => setLink(l)} showEmpty title="the new task" />
      </span>
      <span className="relative flex shrink-0">
        {/* A short wash each time the title's time is picked up or changes. */}
        <AnimatePresence>
          {fromTitle && (
            <motion.span
              key={fromTitle.minutes}
              aria-hidden
              className="pointer-events-none absolute inset-0 rounded-md bg-brand-soft"
              initial={{ opacity: 1 }}
              animate={{ opacity: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.9, ease: "easeOut" }}
            />
          )}
        </AnimatePresence>
        <DurationField
          key={round}
          value={estimate}
          onCommit={(m) => {
            estimateRef.current = m;
            setEstimate(m);
          }}
          onEnter={submit}
          placeholder={fromTitle ? formatDuration(fromTitle.minutes) : "est"}
          aria-label="Estimate for the new task"
          className={cn(
            "relative w-16 text-muted-foreground sm:w-[4.25rem]",
            fromTitle && "placeholder:font-medium placeholder:text-brand"
          )}
        />
        <span className="sr-only" aria-live="polite">
          {fromTitle ? `Estimate ${formatDuration(fromTitle.minutes)}, from the title` : ""}
        </span>
      </span>
      <Button
        type="submit"
        size="icon-xs"
        variant="ghost"
        disabled={!title.trim()}
        aria-label="Add task"
        className="disabled:hidden"
      >
        <CornerDownLeft />
      </Button>
    </form>
  );
}
