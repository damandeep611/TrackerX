"use client";

import { useState } from "react";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { useSkillTags } from "@/hooks/useSkillPage";
import { MAX_TASK_TAGS } from "@/types/skillDashboardTypes";
import { TagsDialog } from "./TagsDialog";

/**
 * A task's tags: tick from the skill's list. New tags are made only in the tag
 * editor (Edit tags), so the list stays short.
 */
export function TagPicker({
  skillId,
  value,
  onChange,
}: {
  skillId: string;
  value: string[];
  onChange: (tags: string[]) => void;
}) {
  const { data } = useSkillTags(skillId);
  const [editing, setEditing] = useState(false);
  const tags = data ?? [];
  const full = value.length >= MAX_TASK_TAGS;

  const toggle = (tag: string) => {
    if (value.includes(tag)) onChange(value.filter((t) => t !== tag));
    else if (!full) onChange([...value, tag]);
  };

  return (
    <div role="group" aria-label="Tags" className="flex flex-wrap items-center gap-1.5">
      {tags.map((t) => (
        <Chip key={t.name} active={value.includes(t.name)} onClick={() => toggle(t.name)}>
          {t.name}
        </Chip>
      ))}
      {data && (
        <Button type="button" size="xs" variant="ghost" className="text-muted-foreground" onClick={() => setEditing(true)}>
          <Pencil className="size-3" />
          {tags.length > 0 ? "Edit tags" : "Add tags to this skill"}
        </Button>
      )}
      {full && tags.length > MAX_TASK_TAGS && (
        <span className="text-xs text-subtle-foreground">Up to {MAX_TASK_TAGS} per task</span>
      )}
      {editing && (
        <TagsDialog
          skillId={skillId}
          onClose={() => setEditing(false)}
          // Keep this task's picks in step with renames, merges and removals.
          onSaved={(saved) => onChange(saved.filter((s) => s.from.some((f) => value.includes(f))).map((s) => s.name))}
        />
      )}
    </div>
  );
}
