"use client";

import { useRef, useState, type KeyboardEvent, type ReactNode, type Ref, type RefObject } from "react";
import { AnimatePresence, motion, Reorder, useDragControls } from "motion/react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpToLine,
  Check,
  ChevronDown,
  CornerDownLeft,
  CornerDownRight,
  GripVertical,
  ListChecks,
  MoreHorizontal,
  Play,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardHeader, CardTitle, Well } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatDuration } from "@/lib/duration";
import { duration, ease, spring } from "@/lib/motion";
import { daysAgoLabel, formatShortDate } from "@/lib/tracker";
import { cn } from "@/lib/utils";
import type { TrackerDayActions, TrackerTask } from "@/types/tracker";
import { DONE_PANEL_SHIFT, DonePanel, DrawnCheck, doneSuggestion, StrikeLine, useSettle } from "./DonePanel";
import { DurationField, InlineText } from "./fields";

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
  cardRef,
  cardClassName,
  dropTarget,
  onDropOnTarget,
  onDragOverTarget,
  fitMarker,
  footer,
  logRoom = null,
}: {
  tasks: TrackerTask[];
  readOnly?: boolean;
  actions: Pick<TrackerDayActions, "addTask" | "updateTask" | "deleteTask" | "reorderTasks" | "completeTask">;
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
  cardRef?: Ref<HTMLDivElement>;
  cardClassName?: string;
  dropTarget?: RefObject<HTMLElement | null>;
  onDropOnTarget?: (taskId: string) => void;
  onDragOverTarget?: (over: boolean) => void;
  /** Up next on today: the first `count` tasks fit before the window ends; `label` goes on the line after them. */
  fitMarker?: { count: number; label: string } | null;
  /** Shown under the list, also while collapsed (the Done card holds Wrap up). */
  footer?: ReactNode;
  /** Minutes the day can still take (`dayLogRoom`), for the done panel; null = not known. */
  logRoom?: number | null;
}) {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const preDragOrderRef = useRef<string[] | null>(null);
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
          onMove={(by) => move(task.id, by)}
          onMakeCurrent={onMakeCurrent ? () => onMakeCurrent(task.id) : undefined}
          dropTarget={dropTarget}
          onDragStartCapture={() => {
            preDragOrderRef.current = tasks.map((t) => t.id);
          }}
          onDragOverTarget={onDragOverTarget}
          onDropOnTarget={(taskId) => {
            const pre = preDragOrderRef.current;
            preDragOrderRef.current = null;
            if (pre) {
              const cur = tasks.map((t) => t.id);
              if (pre.length === cur.length && pre.some((id, idx) => id !== cur[idx])) {
                actions.reorderTasks(pre);
              }
            }
            onDropOnTarget?.(taskId);
          }}
        />,
        fitMarker && fitMarker.count > 0 && i === fitMarker.count - 1 ? fitLine : null,
      ])}
    </AnimatePresence>
  );

  return (
    <Card ref={cardRef} className={cardClassName}>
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

      {!collapsed && (
        <>
          <Well className="p-1.5 sm:p-2">
            {tasks.length > 0 && (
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
              <AddTaskRow grid={grid} onAdd={actions.addTask} first={tasks.length === 0} autoFocus={autoFocusAdd} />
            )}
            {(readOnly || !showAdd) && tasks.length === 0 && (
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
      )}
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
  onMove,
  onMakeCurrent,
  dropTarget,
  onDragStartCapture,
  onDragOverTarget,
  onDropOnTarget,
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
  onMove: (by: -1 | 1) => void;
  onMakeCurrent?: () => void;
  dropTarget?: RefObject<HTMLElement | null>;
  onDragStartCapture?: () => void;
  onDragOverTarget?: (over: boolean) => void;
  onDropOnTarget?: (taskId: string) => void;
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
  const wasOverRef = useRef(false);
  const over =
    task.estimateMinutes && task.actualMinutes ? task.actualMinutes - task.estimateMinutes : 0;

  const isInsideDropTarget = (event: MouseEvent | TouchEvent | PointerEvent) => {
    const el = dropTarget?.current;
    if (!el) return false;
    let x: number | null = null;
    let y: number | null = null;
    if ("clientX" in event && typeof event.clientX === "number") {
      x = event.clientX;
      y = event.clientY;
    } else if ("changedTouches" in event && event.changedTouches.length > 0) {
      x = event.changedTouches[0].clientX;
      y = event.changedTouches[0].clientY;
    }
    if (x === null || y === null) return false;
    const rect = el.getBoundingClientRect();
    return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
  };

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

  const fitEdge = inFit && (
    <span aria-hidden className="pointer-events-none absolute inset-y-0.5 left-0 w-0.5 rounded-full bg-brand/35" />
  );

  const rowClassName = cn(
    "group relative rounded-lg px-2 py-1 transition-[background-color,box-shadow] duration-150",
    "hover:bg-card/70 focus-within:bg-card/70 dark:hover:bg-surface-3/40 dark:focus-within:bg-surface-3/40",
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

        {/* Task title (one line; titles run 80% of body size to keep the list compact). */}
        <motion.div
          className={cn("min-w-0 flex-1 sm:pr-0", twoActions ? "pr-16" : "pr-9")}
          animate={{ opacity: task.done ? 0.55 : 1 }}
          transition={{ duration: duration.slow, ease: ease.out }}
        >
          <div className="flex min-h-7 min-w-0 items-center gap-2">
            <span className="relative min-w-0">
            <InlineText
              value={task.title}
              onCommit={(title) => onUpdate({ title })}
              required
              readOnly={readOnly}
              maxLength={200}
              aria-label="Task"
              className={cn(
                "truncate text-[11.5px] font-medium text-foreground transition-colors duration-300",
                (task.done || settling) && "text-muted-foreground"
              )}
            />
            {settling && <StrikeLine />}
            </span>
            {task.carriedFrom && (
              <span
                title={`Carried over · first planned ${formatShortDate(task.carriedFrom)}`}
                className="hidden shrink-0 items-center gap-1 rounded-full bg-surface-3 px-1.5 py-px text-[11px] text-muted-foreground sm:inline-flex"
              >
                <CornerDownRight className="size-3" aria-hidden />
                {dayDate ? daysAgoLabel(task.carriedFrom, dayDate, true) : formatShortDate(task.carriedFrom)}
              </span>
            )}
          </div>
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
          {over !== 0 && (
            <span className="tabular px-1.5 text-[11px] text-subtle-foreground" title="Compared with the estimate">
              {over > 0 ? "+" : "−"}
              {formatDuration(Math.abs(over))}
            </span>
          )}
        </div>

        {!readOnly && (
          <div className="absolute top-1 right-1.5 flex items-center justify-end gap-0.5 sm:static">
            {onMakeCurrent && (
              <Button
                type="button"
                size="icon-xs"
                variant="ghost"
                aria-label={`Start ${task.title}`}
                onClick={onMakeCurrent}
                className={REVEAL_ON_HOVER}
              >
                <Play className="size-3.5" aria-hidden />
              </Button>
            )}
            <RowMenu
              task={task}
              reorderable={reorderable}
              canUp={index > 0}
              canDown={index < count - 1}
              onToggle={toggleDone}
              onMove={onMove}
              onMakeCurrent={onMakeCurrent}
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
        </motion.div>
      </div>
      <AnimatePresence>
        {panelOpen && !task.done && (
          <DonePanel
            key="done-panel"
            task={task}
            dayRoom={logRoom}
            className="inset-y-0.5"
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
      onDragStart={() => {
        setDragging(true);
        wasOverRef.current = false;
        onDragStartCapture?.();
      }}
      onDrag={(event) => {
        if (!dropTarget) return;
        const inside = isInsideDropTarget(event);
        if (inside !== wasOverRef.current) {
          wasOverRef.current = inside;
          onDragOverTarget?.(inside);
        }
      }}
      onDragEnd={(event) => {
        setDragging(false);
        const inside = dropTarget ? isInsideDropTarget(event) : false;
        wasOverRef.current = false;
        onDragOverTarget?.(false);
        if (inside) {
          onDropOnTarget?.(task.id);
        }
      }}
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
  onDelete,
}: {
  task: TrackerTask;
  reorderable: boolean;
  canUp: boolean;
  canDown: boolean;
  onToggle: () => void;
  onMove: (by: -1 | 1) => void;
  onMakeCurrent?: () => void;
  onDelete: () => void;
}) {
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
            Make current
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
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onSelect={onDelete}>
          <Trash2 />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Last row: type a task, Tab to the estimate, Enter adds it and you keep typing. */
export const ADD_TASK_INPUT_ID = "tracker-add-task";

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
  // Enter in the estimate commits and submits in the same tick, so read the latest value from a ref.
  const estimateRef = useRef<number | null>(null);
  // Remount the estimate field after each add so its text clears.
  const [round, setRound] = useState(0);

  const submit = () => {
    const t = title.trim();
    if (!t) return;
    onAdd({ title: t, estimateMinutes: estimateRef.current });
    setTitle("");
    setEstimate(null);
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
      <input
        ref={titleRef}
        id={ADD_TASK_INPUT_ID}
        autoFocus={autoFocus}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && setTitle("")}
        maxLength={200}
        placeholder={first ? "What's the first thing today?" : "Add a task…"}
        aria-label="New task"
        className="h-7 min-w-0 flex-1 bg-transparent text-[11.5px] outline-none placeholder:text-subtle-foreground sm:col-span-2"
      />
      <DurationField
        key={round}
        value={estimate}
        onCommit={(m) => {
          estimateRef.current = m;
          setEstimate(m);
        }}
        onEnter={submit}
        placeholder="est"
        aria-label="Estimate for the new task"
        className="w-16 text-muted-foreground sm:w-[4.25rem] sm:mr-[5.1rem] sm:justify-self-end"
      />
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
