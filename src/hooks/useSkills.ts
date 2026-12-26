"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { addSkillCard, deleteSkillCard, getSkillCard, updateSkillAppearance } from "@/actions/skillCardAction";
import { unwrap } from "@/lib/action-result";
import { queryKeys } from "@/lib/query-keys";

export type SkillListItem = Awaited<ReturnType<typeof getSkillCard>>[number];

// ---------- Skill list (dashboard) ----------

export function useSkillCards() {
  return useQuery({
    queryKey: queryKeys.skills.list(),
    queryFn: () => getSkillCard(),
  });
}

export function useAddSkillCard() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof addSkillCard>[0]) => unwrap(addSkillCard(input)),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.skills.list() }),
  });
}

export function useDeleteSkillCard() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => unwrap(deleteSkillCard(id)),
    // Optimistically drop the card; roll back if the server refuses.
    onMutate: async (skillId: string) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.skills.list() });
      const previous = queryClient.getQueryData<SkillListItem[]>(queryKeys.skills.list());
      queryClient.setQueryData<SkillListItem[]>(queryKeys.skills.list(), (old) =>
        old?.filter((s) => s.id !== skillId)
      );
      return { previous };
    },
    onError: (_err, _id, ctx) => {
      if (ctx?.previous) queryClient.setQueryData(queryKeys.skills.list(), ctx.previous);
    },
    onSettled: (_data, _err, skillId) => {
      queryClient.removeQueries({ queryKey: queryKeys.skills.detail(skillId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.skills.list() });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
    },
  });
}

/** Icon + color. Optimistic on the list; the skill page refreshes its server props. */
export function useUpdateSkillAppearance() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Parameters<typeof updateSkillAppearance>[0]) => unwrap(updateSkillAppearance(input)),
    onMutate: async (input: { id: string; skillColor: string; icon: string }) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.skills.list() });
      const previous = queryClient.getQueryData<SkillListItem[]>(queryKeys.skills.list());
      queryClient.setQueryData<SkillListItem[]>(queryKeys.skills.list(), (old) =>
        old?.map((s) => (s.id === input.id ? { ...s, skillColor: input.skillColor, icon: input.icon } : s))
      );
      return { previous };
    },
    onError: (_err, _input, ctx) => {
      if (ctx?.previous) queryClient.setQueryData(queryKeys.skills.list(), ctx.previous);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.skills.list() }),
  });
}
