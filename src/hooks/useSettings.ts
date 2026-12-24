"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-hot-toast";
import { getSettings, updateSettings } from "@/actions/settingsActions";
import { queryKeys } from "@/lib/query-keys";
import { DEFAULT_SETTINGS, type SettingsPatch, type UserSettings } from "@/types/settings";

/** The user's settings (prefetched by the dashboard layout, so they're there on first paint). */
export function useSettings(): UserSettings {
  const { data } = useQuery({ queryKey: queryKeys.settings(), queryFn: () => getSettings(), staleTime: 5 * 60_000 });
  return data ?? DEFAULT_SETTINGS;
}

export function useUpdateSettings(): (patch: SettingsPatch) => void {
  const qc = useQueryClient();
  const key = queryKeys.settings();
  const mutationKey = [...key, "update"];
  const { mutate } = useMutation({
    mutationKey,
    // One at a time, in order, so two quick switches can't land the wrong way round.
    scope: { id: "settings" },
    mutationFn: async (patch: SettingsPatch) => {
      const r = await updateSettings(patch);
      if (!r.success) throw new Error(r.error);
    },
    onMutate: async (patch) => {
      await qc.cancelQueries({ queryKey: key });
      qc.setQueryData<UserSettings>(key, (s) => ({ ...(s ?? DEFAULT_SETTINGS), ...patch }));
    },
    onError: () => toast.error("Couldn't save that setting"),
    onSettled: (_r, _e, patch) => {
      // The refetch also undoes a change that failed; only once nothing else is on its way.
      if (qc.isMutating({ mutationKey }) <= 1) qc.invalidateQueries({ queryKey: key });
      const hours = patch.usualHoursOn !== undefined || patch.usualFrom !== undefined || patch.usualMinutes !== undefined;
      if (hours) qc.invalidateQueries({ queryKey: queryKeys.tracker.all });
    },
  });
  return mutate;
}
