"use client";

import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import {
  createSandbox,
  deleteSandbox,
  deleteSandboxLog,
  getSandboxes,
  getSandboxLogs,
  getSandboxOverview,
  getSandboxShelf,
  logSandboxSession,
  restoreSandboxLog,
  setMilestoneLabel,
  setSandboxIcon,
} from "@/actions/sandboxActions";
import { localDateKey } from "@/lib/duration";
import { unwrap } from "@/lib/action-result";
import { queryKeys } from "@/lib/query-keys";
import { sandboxColors } from "@/lib/sandbox-stack";
import type {
  SandboxLog,
  SandboxOverview,
  SandboxShelfItem,
  SandboxSummary,
} from "@/types/sandbox";

/**
 * Data + mutations for the sandbox pages. Keys live under
 * `queryKeys.sandboxes`; `detail(id)` refreshes everything for one sandbox.
 * Logging time is optimistic on the list, the overview and the session list.
 */

type List = Awaited<ReturnType<typeof getSandboxes>>;

const isTemp = (id: string) => id.startsWith("temp-");
const tempId = () => `temp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

/* ---------------------------------- reads --------------------------------- */

export function useSandboxes() {
  return useQuery({ queryKey: queryKeys.sandboxes.list(), queryFn: () => getSandboxes() });
}

/** Last sessions, milestones and pace of every sandbox (the list page). */
export function useSandboxShelf() {
  return useQuery({ queryKey: queryKeys.sandboxes.shelf(), queryFn: () => getSandboxShelf() });
}

/** A sandbox's colour (see `sandboxColors`); the app color until the list is there. */
export function useSandboxColor(id: string): string {
  const list = useSandboxes().data?.sandboxes ?? [];
  return sandboxColors(list)[id] ?? "var(--brand-fill)";
}

export function useSandboxOverview(id: string) {
  return useQuery({ queryKey: queryKeys.sandboxes.overview(id), queryFn: () => getSandboxOverview(id) });
}

export function useSandboxLogs(id: string) {
  return useQuery({ queryKey: queryKeys.sandboxes.logs(id), queryFn: () => getSandboxLogs(id) });
}

/* --------------------------------- caches --------------------------------- */

type Snapshot = [readonly unknown[], unknown][];

/** Cancel + snapshot several queries so one rollback restores them all. */
async function snapshot(qc: QueryClient, keys: readonly (readonly unknown[])[]): Promise<Snapshot> {
  await Promise.all(keys.map((queryKey) => qc.cancelQueries({ queryKey })));
  return keys.map((k) => [k, qc.getQueryData(k)]);
}

function restore(qc: QueryClient, snap?: Snapshot) {
  snap?.forEach(([k, data]) => qc.setQueryData(k, data));
}

/** Add `delta` minutes to the sandbox's totals wherever they're cached. */
function bumpMinutes(qc: QueryClient, sandboxId: string, delta: number, { date, title }: Pick<SandboxLog, "date" | "title">) {
  qc.setQueryData<List>(queryKeys.sandboxes.list(), (old) =>
    old && {
      ...old,
      sandboxes: old.sandboxes.map((s) => {
        if (s.id !== sandboxId) return s;
        return {
          ...s,
          totalMinutes: Math.max(s.totalMinutes + delta, 0),
          lastLogged: delta > 0 && date > (s.lastLogged ?? "") ? date : s.lastLogged,
        };
      }),
    }
  );
  qc.setQueryData<Record<string, SandboxShelfItem>>(queryKeys.sandboxes.shelf(), (old) => {
    const item = old?.[sandboxId];
    if (!old || !item) return old;
    const recent = [...item.recent];
    if (delta > 0) {
      // Before the sessions of that day and earlier ones (Undo can bring back an older one).
      const i = recent.findIndex((l) => l.date <= date);
      recent.splice(i < 0 ? recent.length : i, 0, { title, minutes: delta, date });
    } else {
      const i = recent.findIndex((l) => l.date === date && l.minutes === -delta && l.title === title);
      if (i >= 0) recent.splice(i, 1);
    }
    return { ...old, [sandboxId]: { ...item, recent: recent.slice(0, 4) } };
  });
  qc.setQueryData<SandboxOverview | null>(queryKeys.sandboxes.overview(sandboxId), (old) =>
    old && {
      ...old,
      insights: { ...old.insights, totalMinutes: Math.max(old.insights.totalMinutes + delta, 0) },
    }
  );
}

/* ------------------------------- sandboxes -------------------------------- */

export function useCreateSandbox() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { name: string; targetHours: number; icon?: string }) =>
      unwrap(createSandbox(input)).then((r) => r.sandbox),
    onSuccess: (sandbox) =>
      qc.setQueryData<List>(queryKeys.sandboxes.list(), (old) =>
        old ? { ...old, sandboxes: [sandbox, ...old.sandboxes] } : old
      ),
    onSettled: () => qc.invalidateQueries({ queryKey: queryKeys.sandboxes.list() }),
  });
}

export function useSetSandboxIcon(sandboxId: string) {
  const qc = useQueryClient();
  const overviewKey = queryKeys.sandboxes.overview(sandboxId);
  return useMutation({
    mutationFn: (icon: string) => unwrap(setSandboxIcon({ sandboxId, icon })),
    onMutate: async (icon) => {
      const snap = await snapshot(qc, [queryKeys.sandboxes.list(), overviewKey]);
      qc.setQueryData<List>(queryKeys.sandboxes.list(), (old) =>
        old && { ...old, sandboxes: old.sandboxes.map((s) => (s.id === sandboxId ? { ...s, icon } : s)) }
      );
      qc.setQueryData<SandboxOverview | null>(overviewKey, (old) =>
        old ? { ...old, sandbox: { ...old.sandbox, icon } } : old
      );
      return { snap };
    },
    onError: (_e, _icon, ctx) => restore(qc, ctx?.snap),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: queryKeys.sandboxes.list() });
      qc.invalidateQueries({ queryKey: overviewKey });
    },
  });
}

export function useDeleteSandbox() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => unwrap(deleteSandbox(id)),
    onMutate: async (id) => {
      const snap = await snapshot(qc, [queryKeys.sandboxes.list()]);
      qc.setQueryData<List>(queryKeys.sandboxes.list(), (old) =>
        old && { ...old, sandboxes: old.sandboxes.filter((s) => s.id !== id) }
      );
      return { snap };
    },
    onError: (_e, _id, ctx) => restore(qc, ctx?.snap),
    onSettled: () => qc.invalidateQueries({ queryKey: queryKeys.sandboxes.list() }),
  });
}

/* -------------------------------- sessions -------------------------------- */

/** Log a session ending now on the local date. `log` resolves to the saved entry. */
export function useLogSandboxTime(sandboxId: string) {
  const qc = useQueryClient();
  const keys = [
    queryKeys.sandboxes.list(),
    queryKeys.sandboxes.shelf(),
    queryKeys.sandboxes.overview(sandboxId),
    queryKeys.sandboxes.logs(sandboxId),
  ] as const;
  const settle = () => {
    qc.invalidateQueries({ queryKey: queryKeys.sandboxes.overview(sandboxId) });
    qc.invalidateQueries({ queryKey: queryKeys.sandboxes.list() });
    qc.invalidateQueries({ queryKey: queryKeys.sandboxes.shelf() });
  };

  const log = useMutation({
    mutationFn: (input: { minutes: number; title?: string | null; date: string }) =>
      unwrap(logSandboxSession({ sandboxId, ...input })).then((r) => r.log),
    onMutate: async ({ minutes, title, date }) => {
      const snap = await snapshot(qc, keys);
      const temp: SandboxLog = {
        id: tempId(),
        title: title?.trim() || null,
        minutes,
        date,
        createdAt: new Date().toISOString(),
      };
      bumpMinutes(qc, sandboxId, minutes, temp);
      qc.setQueryData<SandboxLog[]>(queryKeys.sandboxes.logs(sandboxId), (old) => old && [temp, ...old]);
      return { snap, tempId: temp.id };
    },
    onSuccess: (saved, _v, ctx) =>
      qc.setQueryData<SandboxLog[]>(queryKeys.sandboxes.logs(sandboxId), (old) =>
        old?.map((l) => (l.id === ctx?.tempId ? { ...saved, key: ctx.tempId } : l))
      ),
    onError: (_e, _v, ctx) => restore(qc, ctx?.snap),
    onSettled: settle,
  });

  const remove = useMutation({
    mutationFn: (entry: SandboxLog) => {
      if (isTemp(entry.id)) throw new Error("Session is still saving");
      return unwrap(deleteSandboxLog(entry.id));
    },
    onMutate: async (entry) => {
      const snap = await snapshot(qc, keys);
      bumpMinutes(qc, sandboxId, -entry.minutes, entry);
      qc.setQueryData<SandboxLog[]>(queryKeys.sandboxes.logs(sandboxId), (old) =>
        old?.filter((l) => l.id !== entry.id)
      );
      return { snap };
    },
    onError: (_e, _v, ctx) => restore(qc, ctx?.snap),
    onSettled: () => {
      settle();
      qc.invalidateQueries({ queryKey: queryKeys.sandboxes.logs(sandboxId) });
    },
  });

  /** Undo of `remove`: the session comes back with its day and time. */
  const restoreLog = useMutation({
    mutationFn: ({ title, minutes, date, createdAt }: SandboxLog) =>
      unwrap(restoreSandboxLog({ sandboxId, title, minutes, date, createdAt })).then((r) => r.log),
    onMutate: async (entry) => {
      const snap = await snapshot(qc, keys);
      const temp: SandboxLog = { ...entry, id: tempId() };
      bumpMinutes(qc, sandboxId, entry.minutes, entry);
      qc.setQueryData<SandboxLog[]>(
        queryKeys.sandboxes.logs(sandboxId),
        (old) =>
          old &&
          [...old, temp].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
      );
      return { snap, tempId: temp.id };
    },
    onSuccess: (saved, _v, ctx) =>
      qc.setQueryData<SandboxLog[]>(queryKeys.sandboxes.logs(sandboxId), (old) =>
        old?.map((l) => (l.id === ctx?.tempId ? { ...saved, key: ctx.tempId } : l))
      ),
    onError: (_e, _v, ctx) => restore(qc, ctx?.snap),
    onSettled: settle,
  });

  return { log, remove, restoreLog };
}

/** Convenience for "log N minutes, ended now". */
export const sessionNow = (minutes: number, title?: string | null) => ({
  minutes,
  title,
  date: localDateKey(),
});

/* ------------------------------- milestones ------------------------------- */

export function useSetMilestone(sandboxId: string) {
  const qc = useQueryClient();
  const key = queryKeys.sandboxes.overview(sandboxId);
  return useMutation({
    mutationFn: ({ hourMark, label }: { hourMark: number; label: string | null }) =>
      unwrap(setMilestoneLabel({ sandboxId, hourMark, label })),
    onMutate: async ({ hourMark, label }) => {
      const snap = await snapshot(qc, [key]);
      const name = label?.trim();
      qc.setQueryData<SandboxOverview | null>(key, (old) => {
        if (!old) return old;
        const rest = old.milestones.filter((m) => m.hourMark !== hourMark);
        const milestones = name ? [...rest, { hourMark, label: name }] : rest;
        return { ...old, milestones: milestones.sort((a, b) => a.hourMark - b.hourMark) };
      });
      return { snap };
    },
    onError: (_e, _v, ctx) => restore(qc, ctx?.snap),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: key });
      qc.invalidateQueries({ queryKey: queryKeys.sandboxes.shelf() });
    },
  });
}

export type { SandboxSummary };
