/**
 * Single source of truth for React Query keys.
 * Keys are hierarchical so a prefix invalidates everything under it, e.g.
 * `queryKeys.skills.detail(id)` invalidates that skill's tasks, insights and
 * tags in one call.
 */
export const queryKeys = {
  settings: () => ["settings"] as const,
  skills: {
    all: ["skills"] as const,
    list: () => [...queryKeys.skills.all, "list"] as const,
    detail: (skillId: string) => [...queryKeys.skills.all, "detail", skillId] as const,
    tasks: (skillId: string) => [...queryKeys.skills.detail(skillId), "tasks"] as const,
    insights: (skillId: string) => [...queryKeys.skills.detail(skillId), "insights"] as const,
    sessions: (skillId: string) => [...queryKeys.skills.detail(skillId), "sessions"] as const,
    tags: (skillId: string) => [...queryKeys.skills.detail(skillId), "tags"] as const,
    linked: (skillId: string) => [...queryKeys.skills.detail(skillId), "linked"] as const,
  },
  dashboard: {
    all: ["dashboard"] as const,
    insights: () => [...queryKeys.dashboard.all, "insights"] as const,
  },
  sandboxes: {
    all: ["sandboxes"] as const,
    list: () => [...queryKeys.sandboxes.all, "list"] as const,
    rulers: () => [...queryKeys.sandboxes.all, "rulers"] as const,
    detail: (id: string) => [...queryKeys.sandboxes.all, "detail", id] as const,
    overview: (id: string) => [...queryKeys.sandboxes.detail(id), "overview"] as const,
    logs: (id: string) => [...queryKeys.sandboxes.detail(id), "logs"] as const,
  },
  tracker: {
    all: ["tracker"] as const,
    day: (date: string) => [...queryKeys.tracker.all, "day", date] as const,
    history: () => [...queryKeys.tracker.all, "history"] as const,
    backlog: () => [...queryKeys.tracker.all, "backlog"] as const,
  },
};
