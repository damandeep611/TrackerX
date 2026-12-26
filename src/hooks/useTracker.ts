"use client";

import { useRef } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-hot-toast";
import {
  addBacklogItem,
  addTomorrowItem,
  addTrackerTask,
  closeTrackerDay,
  deleteTrackerTask,
  dismissCarryIn,
  getTrackerBacklog,
  getTrackerDay,
  getTrackerHistory,
  completeTrackerTask,
  importCarryIn,
  moveTaskToBacklog,
  pullBacklogItems,
  removeBacklogItem,
  removeTomorrowItem,
  reopenTrackerDay,
  reorderTrackerTasks,
  setCurrentTask,
  updateBacklogItem,
  updateTomorrowItem,
  updateTrackerDay,
  updateTrackerTask,
} from "@/actions/trackerActions";
import { undoToast } from "@/components/ui/undo-toast";
import { useHydrated } from "@/hooks/useHydrated";
import { localDateKey } from "@/lib/duration";
import { queryKeys } from "@/lib/query-keys";
import { MAX_TRACKER_TASK_MINUTES } from "@/types/tracker";
import { adjustLogs, BACKLOG_HAS_TIME_MESSAGE, carriedEstimate, dayFullMessage, dayLogRoom, keptTaps, withoutDoneLogs } from "@/lib/tracker";
import type {
  BacklogItem,
  SkillLink,
  TomorrowItem,
  TrackerBacklogActions,
  TrackerDayActions,
  TrackerDayData,
  TrackerTask,
  TrackerTaskPatch,
} from "@/types/tracker";

/**
 * Data + mutations for /dashboard/tracker. Every change is optimistic on the
 * day's cache (`queryKeys.tracker.day(date)`); the day refetches once the last
 * pending change settles, and History is marked stale.
 */

const isTemp = (id: string) => id.startsWith("temp-");
const tempId = () => `temp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

async function unwrap<T extends { success: boolean; error?: string }>(p: Promise<T>) {
  const r = await p;
  if (!r.success) throw new Error(r.error || "Something went wrong");
  return r as Extract<T, { success: true }>;
}

/* ---------------------------------- reads --------------------------------- */

export function useTrackerDay(date: string) {
  // Keep showing the previous day while the next one loads (the view goes read-only meanwhile).
  return useQuery({
    queryKey: queryKeys.tracker.day(date),
    queryFn: () => getTrackerDay(date),
    placeholderData: keepPreviousData,
  });
}

/**
 * Today's unfinished tasks, for the sidebar badge. Waits for hydration so the
 * date is the browser's (the server doesn't know the local day); shares the
 * day's cache with the tracker page, so ticking a task updates it.
 */
export function useTodayOpenTasks(): number | null {
  const hydrated = useHydrated();
  const date = hydrated ? localDateKey() : "";
  const { data } = useQuery({
    queryKey: queryKeys.tracker.day(date),
    queryFn: () => getTrackerDay(date),
    enabled: hydrated,
    staleTime: 60_000,
  });
  if (!data) return null;
  // A closed day has nothing left to do here: its open tasks moved to tomorrow or stay behind.
  return data.day.closedAt ? 0 : data.day.tasks.filter((t) => !t.done).length;
}

export function useTrackerHistory(enabled = true) {
  return useQuery({ queryKey: queryKeys.tracker.history(), queryFn: () => getTrackerHistory(), enabled });
}

/* -------------------------------- mutations ------------------------------- */

/** One optimistic change: how it looks in the cache, and the server call. */
interface Op {
  apply?: (d: TrackerDayData) => TrackerDayData;
  run: () => Promise<unknown>;
  onSuccess?: (result: unknown) => void;
  /** Skills whose totals this changes (their pages, the sidebar and Overview refetch). */
  skills?: (string | null | undefined)[];
}

const TASK_FIELDS = ["title", "estimateMinutes", "actualMinutes", "done", "carry", "blockSize", "skillId", "skillTag"] as const;

/** Task changes that show on a linked skill: its hours, or the title its page lists. */
const SKILL_FIELDS = ["title", "actualMinutes", "done", "skillId", "skillTag"] as const;

type NewTask = Omit<TrackerTask, "id"> & { index?: number };

const mapDay = (fn: (day: TrackerDayData["day"]) => TrackerDayData["day"]) => (d: TrackerDayData) => ({
  ...d,
  day: fn(d.day),
});

/** Everything the Today view can change, for one date. */
export function useTrackerActions(date: string): TrackerDayActions {
  const qc = useQueryClient();
  const key = queryKeys.tracker.day(date);
  const mutationKey = [...key, "mutate"];
  const backlogKey = queryKeys.tracker.backlog();
  const reorderTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { mutate } = useMutation({
    mutationKey,
    mutationFn: (op: Op) => op.run(),
    onMutate: async (op) => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<TrackerDayData>(key);
      if (prev && op.apply) qc.setQueryData(key, op.apply(prev));
      return { prev };
    },
    onError: (err, _op, ctx) => {
      if (ctx?.prev) qc.setQueryData(key, ctx.prev);
      toast.error(err.message || "Couldn't save that change");
    },
    onSuccess: (result, op) => op.onSuccess?.(result),
    onSettled: (_result, _err, op) => {
      const skills = new Set(op.skills?.filter((id): id is string => !!id));
      if (skills.size > 0) {
        for (const id of skills) qc.invalidateQueries({ queryKey: queryKeys.skills.detail(id) });
        qc.invalidateQueries({ queryKey: queryKeys.skills.list() });
        qc.invalidateQueries({ queryKey: queryKeys.dashboard.all });
      }
      // Refetch only when nothing else is in flight, so a refetch can't undo a pending optimistic change.
      if (qc.isMutating({ mutationKey }) <= 1) qc.invalidateQueries({ queryKey: key });
      qc.invalidateQueries({ queryKey: queryKeys.tracker.history(), refetchType: "none" });
    },
  });

  const current = () => qc.getQueryData<TrackerDayData>(key);

  /** Swap a temp id for the saved row, then send any edits made while it was saving. */
  const settleTask = (temp: string, saved: TrackerTask) => {
    const local = current()?.day.tasks.find((t) => t.id === temp);
    qc.setQueryData<TrackerDayData>(key, (d) =>
      d && mapDay((day) => ({ ...day, tasks: day.tasks.map((t) => (t.id === temp ? { ...t, id: saved.id } : t)) }))(d)
    );
    if (!local) return;
    const patch: TrackerTaskPatch = {};
    for (const f of TASK_FIELDS) {
      if (local[f] !== saved[f]) (patch as Record<string, unknown>)[f] = local[f];
    }
    if (JSON.stringify(local.blockTaps) !== JSON.stringify(saved.blockTaps)) patch.blockTaps = local.blockTaps;
    if (Object.keys(patch).length > 0) updateTask(saved.id, patch);
  };

  const insertTask = (input: NewTask) => {
    // Undo of a delete brings the task's time back: it must still fit in the day.
    if (!fitsInDay(input.actualMinutes ?? 0)) return;
    const id = tempId();
    const { index, ...fields } = input;
    mutate({
      apply: mapDay((day) => {
        const tasks = [...day.tasks];
        tasks.splice(index ?? tasks.length, 0, { id, ...fields });
        return { ...day, tasks };
      }),
      run: () => unwrap(addTrackerTask({ date, ...fields, index })).then((r) => r.task),
      onSuccess: (task) => settleTask(id, task as TrackerTask),
      skills: input.actualMinutes ? [input.skillId] : undefined,
    });
  };

  /** A task after a patch, with its time logs kept in step (as the server does). */
  const patched = (t: TrackerTask, patch: TrackerTaskPatch): TrackerTask => {
    if (patch.actualMinutes !== undefined) {
      const before = t.actualMinutes ?? 0;
      const after = patch.actualMinutes ?? 0;
      const logs = adjustLogs(t.logs, before, after, new Date().toISOString(), patch.blockTaps !== undefined);
      const next = { ...t, ...patch, logs };
      // Time lowered by hand: the newest tapped blocks open again.
      return after < before && patch.blockTaps === undefined ? { ...next, blockTaps: keptTaps(next) } : next;
    }
    if (patch.done === false && t.done) return { ...t, ...patch, ...withoutDoneLogs(t) };
    return { ...t, ...patch };
  };

  /**
   * True when `add` more minutes fit in the day (see `dayLogCap`); otherwise
   * says why in a toast. The server checks the same rule.
   */
  const fitsInDay = (add: number) => {
    const tasks = current()?.day.tasks;
    if (add <= 0 || !tasks) return true;
    const now = new Date();
    const today = localDateKey(now);
    const room = dayLogRoom(date, today, now.getHours() * 60 + now.getMinutes(), tasks);
    if (add <= room) return true;
    toast.error(dayFullMessage(room, date === today));
    return false;
  };

  const updateTask = (id: string, patch: TrackerTaskPatch) => {
    const t = current()?.day.tasks.find((x) => x.id === id);
    if (patch.actualMinutes !== undefined) {
      if (t && !fitsInDay((patch.actualMinutes ?? 0) - (t.actualMinutes ?? 0))) return;
    }
    mutate({
      apply: mapDay((day) => ({
        ...day,
        currentTaskId: patch.done === true && day.currentTaskId === id ? null : day.currentTaskId,
        tasks: day.tasks.map((t) => (t.id === id ? patched(t, patch) : t)),
      })),
      // Edits to a task that's still saving are sent by settleTask.
      run: () => (isTemp(id) ? Promise.resolve() : unwrap(updateTrackerTask({ taskId: id, patch }))),
      skills: SKILL_FIELDS.some((f) => patch[f] !== undefined) ? [t?.skillId, patch.skillId] : undefined,
    });
  };

  const settleTomorrow = (temp: string, saved: TomorrowItem) =>
    qc.setQueryData<TrackerDayData>(key, (d) =>
      d && mapDay((day) => ({ ...day, tomorrow: day.tomorrow.map((t) => (t.id === temp ? { ...t, id: saved.id } : t)) }))(d)
    );

  return {
    updateDay: (patch) =>
      mutate({
        apply: mapDay((day) => ({ ...day, ...patch })),
        run: () => unwrap(updateTrackerDay({ date, patch })),
      }),

    addTask: ({ title, estimateMinutes, skillId = null, skillTag = null }) =>
      insertTask({
        title,
        estimateMinutes,
        actualMinutes: null,
        done: false,
        carry: true,
        carriedFrom: null,
        blockSize: null,
        blockTaps: [],
        skillId,
        skillTag,
        logs: [],
      }),

    updateTask,

    completeTask: (id, minutes) => {
      if (!fitsInDay(minutes)) return;
      // A task that's still saving has no server row yet: send the parts through updateTask.
      if (isTemp(id)) {
        const t = current()?.day.tasks.find((x) => x.id === id);
        updateTask(id, { done: true, ...(minutes > 0 ? { actualMinutes: (t?.actualMinutes ?? 0) + minutes } : {}) });
        return;
      }
      mutate({
        apply: mapDay((day) => ({
          ...day,
          currentTaskId: day.currentTaskId === id ? null : day.currentTaskId,
          tasks: day.tasks.map((t) => {
            if (t.id !== id) return t;
            const before = t.actualMinutes ?? 0;
            const add = Math.min(minutes, MAX_TRACKER_TASK_MINUTES - before);
            return {
              ...t,
              done: true,
              actualMinutes: before + add > 0 ? before + add : null,
              logs: add > 0 ? [...t.logs, { minutes: add, loggedAt: new Date().toISOString(), fromDone: true }] : t.logs,
            };
          }),
        })),
        run: () => unwrap(completeTrackerTask({ taskId: id, minutes })),
        skills: minutes > 0 ? [current()?.day.tasks.find((t) => t.id === id)?.skillId] : undefined,
      });
    },

    deleteTask: (id) => {
      const tasks = current()?.day.tasks ?? [];
      const index = tasks.findIndex((t) => t.id === id);
      const task = tasks[index];
      if (!task) return;
      mutate({
        apply: mapDay((day) => ({
          ...day,
          currentTaskId: day.currentTaskId === id ? null : day.currentTaskId,
          tasks: day.tasks.filter((t) => t.id !== id),
        })),
        run: () => (isTemp(id) ? Promise.resolve() : unwrap(deleteTrackerTask(id))),
        skills: task.actualMinutes ? [task.skillId] : undefined,
        onSuccess: () =>
          undoToast(`Deleted “${task.title}”`, () => {
            const { id: _drop, ...fields } = task;
            void _drop;
            insertTask({ ...fields, index });
          }),
      });
    },

    setCurrent: (taskId) => {
      if (taskId && isTemp(taskId)) return;
      mutate({
        apply: mapDay((day) => ({ ...day, currentTaskId: taskId })),
        run: () => unwrap(setCurrentTask({ date, taskId })),
      });
    },

    reorderTasks: (orderedIds) => {
      // Instant in the cache (called on every drag frame); saved once the drag settles.
      qc.setQueryData<TrackerDayData>(key, (d) =>
        d &&
        mapDay((day) => ({
          ...day,
          tasks: orderedIds
            .map((id) => day.tasks.find((t) => t.id === id))
            .filter((t): t is TrackerTask => !!t),
        }))(d)
      );
      if (reorderTimer.current) clearTimeout(reorderTimer.current);
      reorderTimer.current = setTimeout(() => {
        const ids = (current()?.day.tasks ?? []).map((t) => t.id).filter((id) => !isTemp(id));
        mutate({ run: () => unwrap(reorderTrackerTasks({ date, orderedIds: ids })) });
      }, 500);
    },

    addTomorrow: ({ title, estimateMinutes }) => {
      const id = tempId();
      mutate({
        apply: mapDay((day) => ({
          ...day,
          tomorrow: [...day.tomorrow, { id, title, estimateMinutes, carriedFrom: null, sourceTaskId: null, skillId: null, skillTag: null }],
        })),
        run: () => unwrap(addTomorrowItem({ date, title, estimateMinutes })).then((r) => r.item),
        onSuccess: (item) => settleTomorrow(id, item as TomorrowItem),
      });
    },

    updateTomorrow: (id, patch) =>
      mutate({
        apply: mapDay((day) => ({ ...day, tomorrow: day.tomorrow.map((t) => (t.id === id ? { ...t, ...patch } : t)) })),
        run: () => (isTemp(id) ? Promise.resolve() : unwrap(updateTomorrowItem({ id, patch }))),
      }),

    removeTomorrow: (id) =>
      mutate({
        apply: mapDay((day) => ({ ...day, tomorrow: day.tomorrow.filter((t) => t.id !== id) })),
        run: () => (isTemp(id) ? Promise.resolve() : unwrap(removeTomorrowItem(id))),
      }),

    importCarryIn: () =>
      mutate({
        // The server merges and dedupes; the refetch right after shows the result.
        apply: (d) => ({ ...d, carryIn: null }),
        run: () =>
          unwrap(importCarryIn({ date })).then((r) => {
            if (r.added > 0) toast.success(`Added ${r.added} task${r.added === 1 ? "" : "s"}`);
          }),
      }),

    dismissCarryIn: () =>
      mutate({
        apply: (d) => ({ ...d, carryIn: null }),
        run: () => unwrap(dismissCarryIn({ date })),
      }),

    closeDay: () =>
      mutate({
        // Same rule as the server: ticked open tasks go to the end of the Tomorrow list, titles once.
        apply: mapDay((day) => {
          const seen = new Set(day.tomorrow.map((t) => t.title.toLowerCase()));
          const moved: TomorrowItem[] = [];
          for (const t of day.tasks) {
            const k = t.title.toLowerCase();
            if (t.done || !t.carry || isTemp(t.id) || seen.has(k)) continue;
            seen.add(k);
            moved.push({
              id: tempId(),
              title: t.title,
              estimateMinutes: carriedEstimate(t.estimateMinutes, t.actualMinutes),
              carriedFrom: t.carriedFrom ?? day.date,
              sourceTaskId: t.id,
              skillId: t.skillId,
              skillTag: t.skillTag,
            });
          }
          return { ...day, closedAt: new Date().toISOString(), currentTaskId: null, tomorrow: [...day.tomorrow, ...moved] };
        }),
        run: () => unwrap(closeTrackerDay({ date })),
      }),

    reopenDay: () =>
      mutate({
        apply: mapDay((day) => ({ ...day, closedAt: null, tomorrow: day.tomorrow.filter((t) => !t.sourceTaskId) })),
        run: () => unwrap(reopenTrackerDay({ date })),
      }),

    moveToBacklog: (id) => {
      const task = current()?.day.tasks.find((t) => t.id === id);
      if (!task || task.done || isTemp(id)) return;
      if ((task.actualMinutes ?? 0) > 0) {
        toast.error(BACKLOG_HAS_TIME_MESSAGE);
        return;
      }
      const temp = tempId();
      const prevBacklog = qc.getQueryData<BacklogItem[]>(backlogKey);
      qc.setQueryData<BacklogItem[]>(backlogKey, (b) => [
        {
          id: temp,
          title: task.title,
          estimateMinutes: task.estimateMinutes,
          addedOn: task.carriedFrom ?? date,
          skillId: task.skillId,
          skillTag: task.skillTag,
        },
        ...(b ?? []),
      ]);
      mutate({
        apply: mapDay((day) => ({
          ...day,
          currentTaskId: day.currentTaskId === id ? null : day.currentTaskId,
          tasks: day.tasks.filter((t) => t.id !== id),
        })),
        run: () =>
          unwrap(moveTaskToBacklog(id))
            .then((r) => r.item)
            .catch((e) => {
              qc.setQueryData(backlogKey, prevBacklog);
              throw e;
            }),
        onSuccess: (item) => {
          const saved = item as BacklogItem;
          qc.setQueryData<BacklogItem[]>(backlogKey, (b) => b?.map((x) => (x.id === temp ? saved : x)));
          undoToast(`Moved “${task.title}” to the backlog`, () =>
            mutate({
              apply: (d) => {
                qc.setQueryData<BacklogItem[]>(backlogKey, (b) => b?.filter((x) => x.id !== saved.id));
                return d;
              },
              run: () =>
                unwrap(pullBacklogItems({ ids: [saved.id], date, to: "day" })).finally(() =>
                  qc.invalidateQueries({ queryKey: backlogKey })
                ),
            })
          );
        },
      });
    },
  };
}

/* --------------------------------- backlog -------------------------------- */

export function useTrackerBacklog() {
  return useQuery({ queryKey: queryKeys.tracker.backlog(), queryFn: () => getTrackerBacklog() });
}

type BacklogOp = {
  apply?: (items: BacklogItem[]) => BacklogItem[];
  /** Pulling into the day: its tasks / Tomorrow list change too (shown at once, refetched after). */
  applyDay?: (d: TrackerDayData) => TrackerDayData;
  run: () => Promise<unknown>;
  onSuccess?: (result: unknown) => void;
};

/** The Backlog card's changes; `pull` targets the open day (`date`). Optimistic, like the day's. */
export function useBacklogActions(date: string): TrackerBacklogActions {
  const qc = useQueryClient();
  const key = queryKeys.tracker.backlog();
  const dayKey = queryKeys.tracker.day(date);
  const mutationKey = [...key, "mutate"];

  const { mutate } = useMutation({
    mutationKey,
    mutationFn: (op: BacklogOp) => op.run(),
    onMutate: async (op) => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<BacklogItem[]>(key);
      const prevDay = qc.getQueryData<TrackerDayData>(dayKey);
      if (prev && op.apply) qc.setQueryData(key, op.apply(prev));
      if (prevDay && op.applyDay) qc.setQueryData(dayKey, op.applyDay(prevDay));
      return { prev, prevDay };
    },
    onError: (err, op, ctx) => {
      if (ctx?.prev) qc.setQueryData(key, ctx.prev);
      if (op.applyDay && ctx?.prevDay) qc.setQueryData(dayKey, ctx.prevDay);
      toast.error(err.message || "Couldn't save that change");
    },
    onSuccess: (result, op) => op.onSuccess?.(result),
    onSettled: (_r, _e, op) => {
      if (qc.isMutating({ mutationKey }) <= 1) qc.invalidateQueries({ queryKey: key });
      if (op.applyDay) {
        qc.invalidateQueries({ queryKey: dayKey });
        qc.invalidateQueries({ queryKey: queryKeys.tracker.history(), refetchType: "none" });
      }
    },
  });

  const items = () => qc.getQueryData<BacklogItem[]>(key) ?? [];

  const add = (input: { title: string; estimateMinutes: number | null; addedOn?: string } & Partial<SkillLink>) => {
    const id = tempId();
    mutate({
      apply: (b) => [
        {
          id,
          title: input.title,
          estimateMinutes: input.estimateMinutes,
          addedOn: input.addedOn ?? localDateKey(),
          skillId: input.skillId ?? null,
          skillTag: input.skillTag ?? null,
        },
        ...b,
      ],
      run: () => unwrap(addBacklogItem(input)).then((r) => r.item),
      onSuccess: (item) => qc.setQueryData<BacklogItem[]>(key, (b) => b?.map((x) => (x.id === id ? (item as BacklogItem) : x))),
    });
  };

  return {
    add,

    update: (id, patch) =>
      mutate({
        apply: (b) => b.map((x) => (x.id === id ? { ...x, ...patch } : x)),
        run: () => (isTemp(id) ? Promise.resolve() : unwrap(updateBacklogItem({ id, patch }))),
      }),

    remove: (id) => {
      const item = items().find((x) => x.id === id);
      if (!item) return;
      mutate({
        apply: (b) => b.filter((x) => x.id !== id),
        run: () => (isTemp(id) ? Promise.resolve() : unwrap(removeBacklogItem(id))),
        onSuccess: () =>
          undoToast(`Removed “${item.title}”`, () =>
            add({
              title: item.title,
              estimateMinutes: item.estimateMinutes,
              addedOn: item.addedOn,
              skillId: item.skillId,
              skillTag: item.skillTag,
            })
          ),
      });
    },

    pull: (ids, to) => {
      const picked = items().filter((x) => ids.includes(x.id) && !isTemp(x.id));
      if (picked.length === 0) return;
      const set = new Set(picked.map((x) => x.id));
      const age = (x: BacklogItem) => (x.addedOn < date ? x.addedOn : null);
      mutate({
        apply: (b) => b.filter((x) => !set.has(x.id)),
        applyDay: (d) => ({
          ...d,
          day:
            to === "day"
              ? {
                  ...d.day,
                  tasks: [
                    ...d.day.tasks,
                    ...picked.map((x) => ({
                      id: tempId(),
                      title: x.title,
                      estimateMinutes: x.estimateMinutes,
                      actualMinutes: null,
                      done: false,
                      carry: true,
                      carriedFrom: age(x),
                      blockSize: null,
                      blockTaps: [],
                      skillId: x.skillId,
                      skillTag: x.skillTag,
                      logs: [],
                    })),
                  ],
                }
              : {
                  ...d.day,
                  tomorrow: [
                    ...d.day.tomorrow,
                    ...picked.map((x) => ({
                      id: tempId(),
                      title: x.title,
                      estimateMinutes: x.estimateMinutes,
                      carriedFrom: age(x),
                      sourceTaskId: null,
                      skillId: x.skillId,
                      skillTag: x.skillTag,
                    })),
                  ],
                },
        }),
        run: () => unwrap(pullBacklogItems({ ids: picked.map((x) => x.id), date, to })),
      });
    },
  };
}
