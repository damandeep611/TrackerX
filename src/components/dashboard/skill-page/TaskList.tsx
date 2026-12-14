"use client";

import { useState } from "react";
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
import { useDeleteTask, useTagSuggestions, useUpdateTask } from "@/hooks/useSkillPage";
import { formatDuration } from "@/lib/duration";
import type { SkillTask, SkillTaskPatch, TaskStatus } from "@/types/skillDashboardTypes";
import { TaskRow } from "./TaskRow";
import { TaskEditDialog } from "./TaskEditDialog";

const EMPTY: Record<TaskStatus, string> = {
  in_progress: "Nothing in progress. Press S on a task to start it.",
  todo: "No open tasks. Add one below.",
  done: "Nothing finished yet.",
};

/** The tasks of one status (a tab on the skill page), with their edit and delete dialogs. */
export function TaskList({ skillId, tasks, status }: { skillId: string; tasks: SkillTask[]; status: TaskStatus }) {
  const updateTask = useUpdateTask(skillId);
  const deleteTask = useDeleteTask(skillId);
  const { data: tagSuggestions } = useTagSuggestions(skillId);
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

  const list = tasks.filter((t) => t.status === status);

  return (
    <div className="space-y-2">
      {list.length === 0 ? (
        <p className="px-3 py-6 text-center text-sm text-muted-foreground">{EMPTY[status]}</p>
      ) : (
        <div className="space-y-0.5">
          <AnimatePresence initial={false} mode="popLayout">
            {list.map((task) => (
              <TaskRow
                key={task.id}
                task={task}
                skillId={skillId}
                onStatus={setStatus}
                onEdit={setEditing}
                onDelete={requestDelete}
              />
            ))}
          </AnimatePresence>
        </div>
      )}

      <p className="hidden px-2 pb-1 text-[11px] text-subtle-foreground sm:block">
        Focus a task to use shortcuts: <kbd>S</kbd> next status · <kbd>X</kbd> done · <kbd>E</kbd> edit ·{" "}
        <kbd>Del</kbd> delete · <kbd>N</kbd> new task
      </p>

      {editing && (
        <TaskEditDialog
          key={editing.id}
          task={editing}
          onClose={() => setEditing(null)}
          onSave={(patch) => save(editing, patch)}
          recentTags={tagSuggestions?.recent}
          suggestedTags={tagSuggestions?.suggested}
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
