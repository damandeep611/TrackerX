"use client";

import { useState, type ReactNode } from "react";
import { AnimatePresence } from "motion/react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { RollingText } from "@/components/ui/metric";
import { taskKey, useDeleteTask, useUpdateTask } from "@/hooks/useSkillPage";
import { formatDuration } from "@/lib/duration";
import type { SkillTask, SkillTaskPatch, TaskStatus } from "@/types/skillDashboardTypes";
import { TaskRow } from "./TaskRow";
import { TaskEditDialog } from "./TaskEditDialog";

/** Finished tasks shown before "Show all". */
const DONE_SHOWN = 5;

/**
 * Every task of the skill in one list: what's in progress, then to do, the add row
 * (`children`), then the finished ones. With their edit and delete dialogs.
 */
export function TaskList({
  skillId,
  tasks,
  tagColor,
  children,
}: {
  skillId: string;
  tasks: SkillTask[];
  tagColor: (tag: string) => string;
  children: ReactNode;
}) {
  const updateTask = useUpdateTask(skillId);
  const deleteTask = useDeleteTask(skillId);
  const [editing, setEditing] = useState<SkillTask | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<SkillTask | null>(null);

  const fail = (err: Error) => toast.error(err.message || "Something went wrong");

  const setStatus = (task: SkillTask, status: TaskStatus) =>
    updateTask.mutate({ taskId: task.id, patch: { status } }, { onError: fail });

  const save = (task: SkillTask, patch: SkillTaskPatch) => {
    updateTask.mutate({ taskId: task.id, patch }, { onError: fail });
    setEditing(null);
  };

  const remove = (task: SkillTask) =>
    deleteTask.mutate(task.id, {
      onSuccess: () => toast.success("Task deleted"),
      onError: fail,
    });

  // Tasks with logged time need a confirm (their time goes too); empty ones go straight away.
  const requestDelete = (task: SkillTask) =>
    task.minutes > 0 ? setConfirmDelete(task) : remove(task);

  const [allDone, setAllDone] = useState(false);
  const of = (status: TaskStatus) => tasks.filter((t) => t.status === status);
  const open = [...of("in_progress"), ...of("todo")];
  const done = of("done").sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const doneShown = allDone ? done : done.slice(0, DONE_SHOWN);

  const rows = (list: SkillTask[]) => (
    <div className="space-y-0.5">
      <AnimatePresence initial={false} mode="popLayout">
        {list.map((task) => (
          <TaskRow
            key={taskKey(task.id)}
            task={task}
            skillId={skillId}
            tagColor={tagColor}
            onStatus={setStatus}
            onEdit={setEditing}
            onDelete={requestDelete}
          />
        ))}
      </AnimatePresence>
    </div>
  );

  return (
    <div className="space-y-1">
      {open.length === 0 && (
        <p className="px-3 pt-5 pb-3 text-center text-sm text-muted-foreground">
          {tasks.length === 0 ? "No tasks yet. Add what you're working on, then log time on it as you go." : "No open tasks. Add what's next."}
        </p>
      )}
      {rows(open)}
      {children}
      {done.length > 0 && (
        <>
          <p className="px-2.5 pt-3 pb-1 text-xs text-muted-foreground">
            Done <RollingText value={String(done.length)} className="tabular" />
          </p>
          {rows(doneShown)}
          {done.length > DONE_SHOWN && (
            <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => setAllDone((v) => !v)}>
              {allDone ? "Show fewer" : `Show all ${done.length}`}
            </Button>
          )}
        </>
      )}

      <p className="hidden px-2 pt-1 pb-1 text-[11px] text-subtle-foreground sm:block">
        Focus a task to use shortcuts: <kbd>S</kbd> next status · <kbd>X</kbd> done · <kbd>E</kbd> edit ·{" "}
        <kbd>Del</kbd> delete · <kbd>N</kbd> new task
      </p>

      {editing && (
        <TaskEditDialog
          key={editing.id}
          task={editing}
          onClose={() => setEditing(null)}
          onSave={(patch) => save(editing, patch)}
        />
      )}

      <Dialog open={!!confirmDelete} onOpenChange={(o) => !o && setConfirmDelete(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete this task?</DialogTitle>
            <DialogDescription>
              “{confirmDelete?.title}” and the {formatDuration(confirmDelete?.minutes ?? 0)} logged on
              it will be removed from this skill. This can&apos;t be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDelete(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (confirmDelete) remove(confirmDelete);
                setConfirmDelete(null);
              }}
            >
              Delete task
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
