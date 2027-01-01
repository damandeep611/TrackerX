"use client";

import { useMemo, useState, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { CornerDownLeft, Plus, Search } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { IconBadge } from "@/components/ui/icon-badge";
import { sandboxColors } from "@/lib/sandbox-stack";
import { cn } from "@/lib/utils";
import type { SkillListItem } from "@/hooks/useSkills";
import type { SandboxSummary } from "@/types/sandbox";
import { mainNav, sandboxesNav, settingsNav } from "./nav-config";

type Entry = {
  id: string;
  group: "Go to" | "Skills" | "Sandboxes" | "Actions";
  label: string;
  hint?: string;
  icon: React.ReactNode;
  href: string;
};

/**
 * Ctrl/⌘ K: jump to a page, skill or sandbox by typing part of its name.
 * ↑/↓ to move, Enter to open. Mounted only while open, so it starts empty.
 */
export function CommandPalette({
  onClose,
  skills,
  sandboxes,
}: {
  onClose: () => void;
  skills: SkillListItem[];
  /** Null when sandboxes are switched off in Settings. */
  sandboxes: SandboxSummary[] | null;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  const colors = useMemo(() => sandboxColors(sandboxes ?? []), [sandboxes]);
  const entries = useMemo<Entry[]>(
    () => [
      { id: "add-task", group: "Actions", label: "Add a task to today", icon: <Plus />, href: "/dashboard/tracker?add=1", hint: "N" },
      ...[...mainNav, ...(sandboxes ? [sandboxesNav] : []), settingsNav].map((n) => ({ id: n.key, group: "Go to" as const, label: n.title, icon: <n.icon />, href: n.href })),
      ...skills.map((s) => ({
        id: `skill-${s.id}`,
        group: "Skills" as const,
        label: s.skillName,
        hint: s.category,
        icon: <IconBadge icon={s.icon} hints={[s.skillName, s.category]} color={s.skillColor} size="sm" className="size-5 [&_svg]:size-3" />,
        href: `/dashboard/skills/${s.slug}`,
      })),
      ...(sandboxes ?? []).map((s) => ({
        id: `sandbox-${s.id}`,
        group: "Sandboxes" as const,
        label: s.name,
        icon: <IconBadge icon={s.icon} hints={[s.name]} color={colors[s.id]} size="sm" className="size-5 [&_svg]:size-3" />,
        href: `/dashboard/sandbox/${s.id}`,
      })),
    ],
    [skills, sandboxes, colors]
  );

  const q = query.trim().toLowerCase();
  const results = q
    ? entries.filter((e) => e.label.toLowerCase().includes(q) || e.hint?.toLowerCase().includes(q))
    : entries;
  const current = Math.min(active, Math.max(results.length - 1, 0));

  const open = (entry: Entry | undefined) => {
    if (!entry) return;
    onClose();
    router.push(entry.href);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((current + 1) % Math.max(results.length, 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((current - 1 + results.length) % Math.max(results.length, 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      open(results[current]);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="top-[20%] max-w-lg translate-y-0 gap-0 p-0" showCloseButton={false}>
        <DialogTitle className="sr-only">Search</DialogTitle>
        <DialogDescription className="sr-only">Jump to a page, skill or sandbox.</DialogDescription>
        <div className="flex items-center gap-2.5 border-b border-border px-4">
          <Search className="size-4 shrink-0 text-subtle-foreground" aria-hidden />
          <input
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
            placeholder="Search pages, skills, sandboxes…"
            aria-label="Search"
            aria-controls="command-results"
            aria-activedescendant={results[current] ? `cmd-${results[current].id}` : undefined}
            className="h-12 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-subtle-foreground"
          />
          <kbd className="rounded-md border border-border px-1.5 py-0.5 text-[11px] text-subtle-foreground">Esc</kbd>
        </div>
        <ul id="command-results" role="listbox" aria-label="Results" className="max-h-80 overflow-y-auto p-1.5">
          {results.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted-foreground">Nothing matches.</li>}
          {results.map((e, i) => (
            <li key={e.id} role="presentation">
              {(i === 0 || results[i - 1].group !== e.group) && (
                <p className="px-2.5 pt-2 pb-1 text-[11px] font-medium text-subtle-foreground">{e.group}</p>
              )}
              <button
                type="button"
                id={`cmd-${e.id}`}
                role="option"
                aria-selected={i === current}
                tabIndex={-1}
                onMouseMove={() => setActive(i)}
                onClick={() => open(e)}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-foreground [&_svg]:size-4 [&>svg]:text-muted-foreground",
                  i === current && "bg-surface-2"
                )}
              >
                {e.icon}
                <span className="min-w-0 flex-1 truncate">{e.label}</span>
                {e.hint && <span className="truncate text-xs text-subtle-foreground">{e.hint}</span>}
                {i === current && <CornerDownLeft className="size-3.5 text-subtle-foreground" aria-hidden />}
              </button>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
