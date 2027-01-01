"use client";

import { useState, type KeyboardEvent } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowRightLeft,
  Circle,
  CircleCheck,
  CircleDot,
  MoreHorizontal,
  Pencil,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { RollingText } from "@/components/ui/metric";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatDuration } from "@/lib/duration";
import { listItem } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { SkillTask, TaskStatus } from "@/types/skillDashboardTypes";
import { DrawnCheck, StrikeLine, useSettle } from "../tracker/DonePanel";
import { pointsAt, useFocusedTask } from "../tracker/task-focus";
import { LogTimeControl } from "./LogTimeControl";
import { TagDot, tagFocus, titleFocus, UNTAGGED } from "./SkillSideCards";

export const STATUS_META: Record<
  TaskStatus,
  { label: string; icon: typeof Circle; className: string; next: TaskStatus }
> = {
  todo: { label: "To do", icon: Circle, className: "text-subtle-foreground", next: "in_progress" },
  in_progress: { label: "Doing", icon: CircleDot, className: "text-brand", next: "done" },
  done: { label: "Done", icon: CircleCheck, className: "text-success", next: "todo" },
};

/**
 * One task. Keyboard (when the row is focused): S = next status, X = done/undo,
 * E = edit, Delete = delete. Finishing draws the check and strikes the title
 * before the row leaves. Lit while its tag or the task itself is pointed at.
 */
export function TaskRow({
  task,
  skillId,
  tagColor,
  onStatus,
  onEdit,
  onDelete,
}: {
  task: SkillTask;
  skillId: string;
  tagColor: (tag: string) => string;
  onStatus: (task: SkillTask, status: TaskStatus) => void;
  onEdit: (task: SkillTask) => void;
  onDelete: (task: SkillTask) => void;
}) {
  const meta = STATUS_META[task.status];
  const Icon = meta.icon;
  const pending = task.id.startsWith("temp-");
  const done = task.status === "done";
  // Added just now: a short wash, kept on when the saved id replaces the temporary one.
  const [added] = useState(pending);
  const { settlingId, settle } = useSettle(() => onStatus(task, "done"));
  const settling = settlingId !== null;
  const move = (next: TaskStatus) => {
    if (settling) return;
    if (next === "done") settle(task.id, 0);
    else onStatus(task, next);
  };

  const focused = useFocusedTask();
  const lit =
    focused !== null &&
    (focused === titleFocus(task.title) || (task.tags.length ? task.tags : [UNTAGGED]).some((t) => tagFocus(t) === focused));

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget || pending || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === "s") move(meta.next);
    else if (k === "x") move(done ? "todo" : "done");
    else if (k === "e") onEdit(task);
    else if (k === "delete" || k === "backspace") onDelete(task);
    else return;
    e.preventDefault();
  };

  return (
    <motion.div
      layout="position"
      variants={listItem}
      initial="hidden"
      animate="show"
      exit="exit"
      tabIndex={0}
      onKeyDown={onKeyDown}
      aria-label={`${task.title}, ${meta.label}`}
      className={cn(
        "group flex flex-col gap-2 rounded-xl border border-transparent px-2 py-2 outline-none transition-colors sm:flex-row sm:items-center sm:gap-3",
        "hover:border-border hover:bg-surface-2 focus-visible:border-border-strong focus-visible:bg-surface-2",
        lit && "border-border bg-surface-2",
        added && "row-wash",
        pending && "opacity-60"
      )}
      {...pointsAt(titleFocus(task.title))}
    >
      <div className="flex min-w-0 flex-1 items-start gap-2.5">
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              disabled={pending}
              onClick={() => move(meta.next)}
              className={cn(
                "mt-px rounded-full p-0.5 transition-transform outline-none hover:scale-110 focus-visible:ring-[3px] focus-visible:ring-ring active:scale-90",
                settling ? "text-success" : meta.className
              )}
              aria-label={`${meta.label}. Mark as ${STATUS_META[meta.next].label.toLowerCase()}`}
            >
              {settling ? (
                <span className="flex size-[18px] items-center justify-center rounded-full border-[1.5px] border-current">
                  <DrawnCheck className="size-2.5" />
                </span>
              ) : (
                <Icon className="size-[18px]" />
              )}
            </button>
          </TooltipTrigger>
          <TooltipContent>
            Mark as {STATUS_META[meta.next].label.toLowerCase()} <kbd className="ml-1 opacity-70">S</kbd>
          </TooltipContent>
        </Tooltip>

        <div className="min-w-0 flex-1">
          <p
            className={cn(
              "text-sm text-foreground transition-colors",
              settling && "text-muted-foreground",
              done && "text-muted-foreground line-through decoration-border-strong"
            )}
          >
            <span className="relative inline-block max-w-full truncate align-bottom">
              {task.title}
              {settling && <StrikeLine />}
            </span>
          </p>
          {(task.description || task.tags.length > 0) && (
            <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
              {task.tags.map((t) => (
                <span key={t} className="flex max-w-full shrink-0 items-center gap-1.5">
                  <TagDot color={tagColor(t)} />
                  <span className="truncate">{t}</span>
                </span>
              ))}
              {task.description && (
                <span className="min-w-0 truncate text-subtle-foreground">{task.description}</span>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 pl-8 sm:justify-end sm:pl-0">
        {!done && (
          <LogTimeControl
            skillId={skillId}
            taskId={task.id}
            taskTitle={task.title}
            disabled={pending}
            className="sm:translate-x-1.5 sm:opacity-0 sm:transition-[opacity,translate] sm:duration-200 sm:ease-out sm:group-focus-within:translate-x-0 sm:group-focus-within:opacity-100 sm:group-hover:translate-x-0 sm:group-hover:opacity-100"
          />
        )}
        <span
          className={cn(
            "tabular relative min-w-16 rounded-md whitespace-nowrap px-1 py-0.5 text-right text-[13px] font-medium",
            task.minutes ? "text-foreground" : "font-normal text-subtle-foreground"
          )}
          title="Time logged on this task"
        >
          {/* A brief wash each time the logged time changes (not on first render). */}
          <AnimatePresence initial={false}>
            <motion.span
              key={task.minutes}
              aria-hidden
              className="pointer-events-none absolute inset-0 rounded-md bg-brand-soft"
              initial={{ opacity: 1 }}
              animate={{ opacity: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 1, ease: "easeOut" }}
            />
          </AnimatePresence>
          <RollingText value={task.minutes ? formatDuration(task.minutes) : "none"} />
        </span>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              size="icon-xs"
              variant="ghost"
              disabled={pending}
              aria-label={`More actions for ${task.title}`}
            >
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuItem onSelect={() => onEdit(task)}>
              <Pencil />
              Edit
              <DropdownMenuShortcut>E</DropdownMenuShortcut>
            </DropdownMenuItem>
            {(Object.keys(STATUS_META) as TaskStatus[])
              .filter((s) => s !== task.status)
              .map((s) => (
                <DropdownMenuItem key={s} onSelect={() => move(s)}>
                  <ArrowRightLeft />
                  Move to {STATUS_META[s].label}
                </DropdownMenuItem>
              ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={() => onDelete(task)}>
              <Trash2 />
              Delete
              <DropdownMenuShortcut>Del</DropdownMenuShortcut>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </motion.div>
  );
}
