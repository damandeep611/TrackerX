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
  CornerDownRight,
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
import { ProgressBar, RollingText } from "@/components/ui/metric";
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

/**
 * Desktop columns: # / grip · check · task · est / actual · actions.
 * The actions column holds ⋯, or ▶ + ⋯ when tasks can be started from the list.
 * Every cell centres on the first 28px line (h-7) so the row reads as one line.
 */
const GRID_BASE = "sm:grid sm:items-start sm:gap-x-1.5";
const GRID_ONE_ACTION = cn(GRID_BASE, "sm:grid-cols-[1.5rem_1.75rem_minmax(0,1fr)_10rem_1.75rem]");
const GRID_TWO_ACTIONS = cn(GRID_BASE, "sm:grid-cols-[1.5rem_1.75rem_minmax(0,1fr)_10rem_3.625rem]");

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
  const grid = twoActions ? GRID_TWO_ACTIONS : GRID_ONE_ACTION;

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
  const fitLine = fitMarker && tasks.length > 0 && (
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

  const rows = (
    <AnimatePresence initial={false}>
      {fitMarker?.count === 0 && fitLine}
      {tasks.flatMap((task, i) => [
        <TaskRow
          key={task.id}
          task={task}
          index={i}
          inFit={!!fitMarker && i < fitMarker.count}
          count={tasks.length}
          grid={grid}
          twoActions={twoActions}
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
          twoActions={twoActions}
          dayDate={dayDate}
          readOnly={readOnly}
          reorderable={false}
          logRoom={logRoom}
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
          <Well className="p-1.5 sm:p-2">
            {!isEmpty && (
              <div
                aria-hidden
                className={cn(
                  grid,
                  "hidden px-2 pt-1 pb-2 text-[11px] font-medium text-subtle-foreground sm:grid"
                )}
              >
                <span className="text-center">#</span>
                <span />
                <span>Task</span>
                <span className="tabular pr-1.5 text-right">est / actual</span>
                <span />
              </div>
            )}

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
              <AddTaskRow grid={grid} onAdd={actions.addTask} first={isEmpty} autoFocus={autoFocusAdd} />
            )}
            {(readOnly || !showAdd) && isEmpty && (
              <p className="px-3 py-6 text-center text-sm text-muted-foreground">{emptyText}</p>
            )}
          </Well>

          {!readOnly && reorderable && tasks.length > 0 && (
            <p className="hidden px-3 pb-2 text-[11px] text-subtle-foreground sm:block">
              Click any cell to edit · drag the number or <kbd>Alt</kbd>+<kbd>↑</kbd>/<kbd>↓</kbd> to reorder ·
              times like <span className="tabular">45m</span>, <span className="tabular">1h 30m</span>,{" "}
              <span className="tabular">1:45</span>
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
  count,
  grid,
  twoActions,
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
  count: number;
  grid: string;
  twoActions: boolean;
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
  const over =
    task.estimateMinutes && task.actualMinutes ? task.actualMinutes - task.estimateMinutes : 0;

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
    "group relative rounded-lg px-2 py-1 transition-[background-color,box-shadow] duration-150",
    "hover:bg-card/70 focus-within:bg-card/70 dark:hover:bg-surface-3/40 dark:focus-within:bg-surface-3/40",
    isCurrent && "mb-1 bg-brand-soft hover:bg-brand-soft focus-within:bg-brand-soft dark:hover:bg-brand-soft dark:focus-within:bg-brand-soft",
    dragging && "z-10 bg-card shadow-raised ring-1 ring-border-strong dark:bg-surface-3"
  );

  const rowContent = (
    <div className={cn(grid, "flex flex-wrap items-start gap-x-2 gap-y-1")}>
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
            "relative hidden h-7 w-6 shrink-0 items-center justify-center rounded-md text-subtle-foreground sm:flex",
            !readOnly && "cursor-grab touch-none hover:bg-surface-3 active:cursor-grabbing"
          )}
        >
          <span
            className={cn(
              "tabular text-xs transition-opacity",
              !readOnly && "group-hover:opacity-0",
              task.done && "opacity-60"
            )}
          >
            {index + 1}
          </span>
          {!readOnly && (
            <GripVertical className="absolute size-3.5 opacity-0 transition-opacity group-hover:opacity-100" />
          )}
        </button>
      ) : isCurrent ? (
        <span title="In progress" className="hidden h-7 w-6 shrink-0 items-center justify-center sm:flex">
          <LiveDot />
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

        <DoneToggle
          done={task.done || settling}
          disabled={readOnly}
          title={task.title}
          triggerId={task.id}
          onToggle={toggleDone}
        />

        {/* Task title: wraps onto more lines when long; titles run 80% of body size to keep the list compact. */}
        <motion.div
          className={cn("min-w-0 flex-1 sm:pr-0", twoActions ? "pr-16" : "pr-9")}
          animate={{ opacity: task.done ? 0.55 : 1 }}
          transition={{ duration: duration.slow, ease: ease.out }}
        >
          {/* On phones the skill chip drops under the title. */}
          <div className="flex min-h-7 min-w-0 items-start gap-2 py-[3px] max-sm:flex-wrap max-sm:gap-y-1">
            {isCurrent && (
              <span className="flex h-[21px] items-center sm:hidden">
                <LiveDot />
              </span>
            )}
            <span className={cn("relative min-w-0 flex-1", isCurrent ? "max-sm:basis-[80%]" : "max-sm:basis-full")}>
            <InlineText
              value={task.title}
              onCommit={(title) => onUpdate({ title })}
              wrap
              required
              readOnly={readOnly}
              maxLength={MAX_TRACKER_TITLE_LENGTH}
              aria-label="Task"
              className={cn(
                "text-[11.5px] leading-[17px] font-medium text-foreground transition-colors duration-300",
                (task.done || settling) && "text-muted-foreground"
              )}
            />
            {settling && <StrikeLine />}
            </span>
            <SkillChip
              value={task}
              onChange={onUpdate}
              readOnly={readOnly}
              showEmpty={!task.done}
              title={task.title}
              emptyClassName={cn(REVEAL_ON_HOVER, "hidden sm:inline-flex")}
            />
            {task.carriedFrom && (
              <span
                title={`Carried over · first planned ${formatShortDate(task.carriedFrom)}`}
                className="mt-0.5 hidden shrink-0 items-center gap-1 rounded-full bg-surface-3 px-1.5 py-px text-[11px] text-muted-foreground sm:inline-flex"
              >
                <CornerDownRight className="size-3" aria-hidden />
                {dayDate ? daysAgoLabel(task.carriedFrom, dayDate, true) : formatShortDate(task.carriedFrom)}
              </span>
            )}
          </div>
          {task.blockSize && !task.done && !settling && (
            <BlockChips
              task={task}
              readOnly={readOnly}
              logRoom={logRoom}
              onLog={(m) =>
                onUpdate({ actualMinutes: Math.min(MAX_TRACKER_TASK_MINUTES, (task.actualMinutes ?? 0) + m) })
              }
              onFinish={(m) => settle(task.id, m)}
            />
          )}
        </motion.div>

        {/* Times: "est / actual" in one column; under the title on phones. */}
        <div
          className={cn(
            "flex w-full items-center gap-0.5 pl-[1.625rem] sm:w-auto sm:flex-col sm:items-end sm:gap-0 sm:pl-0",
            task.done && "opacity-60"
          )}
        >
          <div className="tabular flex items-center justify-end text-[13px]">
            <DurationField
              value={task.estimateMinutes}
              onCommit={(m) => onUpdate({ estimateMinutes: m })}
              readOnly={readOnly}
              placeholder="est"
              aria-label={`Estimate for ${task.title}`}
              className="w-[4.25rem] text-muted-foreground max-sm:text-left"
            />
            <span className="px-0.5 text-subtle-foreground" aria-hidden>
              /
            </span>
            <span className="relative">
              {/* A brief wash each time the actual time changes (not on first render). */}
              <AnimatePresence initial={false}>
                <motion.span
                  key={task.actualMinutes ?? 0}
                  aria-hidden
                  className="pointer-events-none absolute inset-0 rounded-md bg-brand-soft"
                  initial={{ opacity: 1 }}
                  animate={{ opacity: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 1, ease: "easeOut" }}
                />
              </AnimatePresence>
              <DurationField
                value={task.actualMinutes}
                onCommit={(m) => onUpdate({ actualMinutes: m })}
                readOnly={readOnly}
                placeholder={readOnly ? "—" : "add"}
                aria-label={`Actual time for ${task.title}`}
                className={cn("relative w-[4.25rem] text-left", task.actualMinutes ? "font-medium" : "")}
              />
            </span>
          </div>
          {over !== 0 && !isCurrent && (
            <span className="tabular px-1.5 text-[11px] text-subtle-foreground" title="Compared with the estimate">
              {over > 0 ? "+" : "−"}
              {formatDuration(Math.abs(over))}
            </span>
          )}
        </div>

        {!readOnly && (
          <div className="absolute top-1 right-1.5 flex items-center justify-end gap-0.5 sm:static">
            {isCurrent && onRelease ? (
              <Button
                type="button"
                size="icon-xs"
                variant="ghost"
                aria-label={`Stop working on ${task.title}`}
                title="Back to Up next"
                onClick={onRelease}
                className="text-brand hover:text-brand"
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
                  onClick={onMakeCurrent}
                  className={cn(REVEAL_ON_HOVER, "hover:text-brand")}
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
              onMakeCurrent={onMakeCurrent}
              onRelease={isCurrent ? onRelease : undefined}
              onToBacklog={onToBacklog}
              onBlocks={task.done ? undefined : setBlocks}
              onLink={onUpdate}
              onDelete={onDelete}
            />
          </div>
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
          {isCurrent && !task.done && (
            <NowStrip task={task} readOnly={readOnly} logRoom={logRoom} onUpdate={onUpdate} />
          )}
        </motion.div>
      </div>
      <AnimatePresence>
        {panelOpen && !task.done && (
          <DonePanel
            key="done-panel"
            task={task}
            dayRoom={logRoom}
            className={isCurrent ? "top-0.5 h-8" : "inset-y-0.5"}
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
 * Under the current row: logged of estimate, a progress bar and quick-add
 * buttons. It unfolds when a task becomes current; time added floats up from
 * the button, the number rolls and the bar glows.
 */
function NowStrip({
  task,
  readOnly,
  logRoom,
  onUpdate,
}: {
  task: TrackerTask;
  readOnly?: boolean;
  logRoom: number | null;
  onUpdate: (patch: Partial<TrackerTask>) => void;
}) {
  // Key restarts the float on each press.
  const [float, setFloat] = useState<{ key: number; index: number } | null>(null);
  const actual = task.actualMinutes ?? 0;
  const estimate = task.estimateMinutes ?? 0;
  const left = Math.max(0, estimate - actual);

  return (
    <motion.div
      className="overflow-hidden"
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: "auto", opacity: 1 }}
      transition={{ duration: 0.3, delay: 0.12, ease: ease.out }}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-0.5 pb-1 pl-[1.625rem] sm:pr-1 sm:pl-16">
        <div className="tabular flex min-w-48 flex-1 items-center gap-3 text-xs text-muted-foreground">
          <span className="shrink-0">
            <RollingText value={actual > 0 ? formatDuration(actual) : "0m"} className="font-medium text-foreground" />
            {estimate > 0 ? ` of ${formatDuration(estimate)}` : " logged"}
          </span>
          <ProgressBar
            value={actual}
            max={estimate > 0 ? estimate : Math.max(actual, 1)}
            label={`Progress on ${task.title}`}
            glowOnChange
            className="flex-1"
          />
          {estimate > 0 && <span className="shrink-0">{formatDuration(left) || "0m"} left</span>}
        </div>
        {!readOnly && (
          <div className="flex shrink-0 items-center gap-1">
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
                    className="tabular h-6 rounded-full px-2.5 enabled:active:scale-95"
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
        "group/check relative mt-[5px] flex size-[18px] shrink-0 items-center justify-center rounded-full border-[1.5px] outline-none transition-[background-color,border-color,transform] duration-200 focus-visible:ring-[3px] focus-visible:ring-ring enabled:active:scale-90 sm:mx-auto",
        done
          ? "border-success bg-success text-white"
          : "border-border-strong bg-transparent enabled:hover:border-success/70 enabled:hover:bg-success-soft",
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
  grid,
  onAdd,
  first,
  autoFocus,
}: {
  grid: string;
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
      className={cn(
        grid,
        "mt-1 flex items-center gap-2 rounded-lg border border-dashed border-border-strong/60 px-2 py-1.5 transition-colors",
        "group/add focus-within:border-solid focus-within:border-border-strong focus-within:bg-card dark:focus-within:bg-surface-3/40"
      )}
    >
      {/* The + turns a quarter while you type. */}
      <span className="hidden justify-center text-subtle-foreground sm:flex">
        <Plus className={ADD_PLUS} aria-hidden />
      </span>
      <Plus className={cn(ADD_PLUS, "size-4 shrink-0 text-subtle-foreground sm:hidden")} aria-hidden />
      <span className="flex min-w-0 flex-1 items-center gap-2 sm:col-span-2">
        <input
          ref={titleRef}
          id={ADD_TASK_INPUT_ID}
          autoFocus={autoFocus}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && setTitle("")}
          maxLength={MAX_TRACKER_TITLE_LENGTH}
          placeholder={first ? "What's the first thing today? e.g. Plan the week 30m" : "Add a task… e.g. Fix auth bug 1h30"}
          aria-label="New task"
          className="h-7 min-w-0 flex-1 bg-transparent text-[11.5px] outline-none placeholder:text-subtle-foreground"
        />
        <SkillChip value={link} onChange={(l) => setLink(l)} showEmpty title="the new task" />
      </span>
      <span className="relative flex shrink-0 sm:mr-[5.1rem] sm:justify-self-end">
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
        className="sm:justify-self-end disabled:opacity-0"
      >
        <CornerDownLeft />
      </Button>
    </form>
  );
}
