"use client";

import { useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Loader2, Plus, X } from "lucide-react";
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
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useSaveSkillTags, useSkillTags } from "@/hooks/useSkillPage";
import { listItem } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { MAX_SKILL_TAGS, MAX_TAG_LENGTH, type SkillTagUse } from "@/types/skillDashboardTypes";
import { parseTags } from "./TagListField";

/** A tag being edited: `from` = the saved tags it stands for (none for a new one). */
interface Draft {
  key: string;
  name: string;
  from: string[];
  uses: number;
}

export type SavedTag = { name: string; from: string[] };

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Rows with the same name become one tag; empty rows are dropped. */
function fold(rows: Draft[]): SavedTag[] {
  const out: SavedTag[] = [];
  for (const r of rows) {
    const name = r.name.trim();
    if (!name) continue;
    const same = out.find((o) => sameName(o.name, name));
    if (same) same.from.push(...r.from);
    else out.push({ name, from: [...r.from] });
  }
  return out;
}

/** The skill's tag list: add several at once, rename, merge (same name twice) or remove. Nothing changes until Save. */
export function TagsDialog({
  skillId,
  onClose,
  onSaved,
}: {
  skillId: string;
  onClose: () => void;
  onSaved?: (tags: SavedTag[]) => void;
}) {
  const { data, isError } = useSkillTags(skillId);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Tags</DialogTitle>
          <DialogDescription>
            Up to {MAX_SKILL_TAGS} for this skill. Tasks here and on Today pick from this list.
          </DialogDescription>
        </DialogHeader>
        {data ? (
          <TagsForm skillId={skillId} initial={data} onClose={onClose} onSaved={onSaved} />
        ) : isError ? (
          <p className="text-sm text-muted-foreground">Couldn&apos;t load the tags. Close this and try again.</p>
        ) : (
          <Skeleton className="h-40 rounded-xl" />
        )}
      </DialogContent>
    </Dialog>
  );
}

function TagsForm({
  skillId,
  initial,
  onClose,
  onSaved,
}: {
  skillId: string;
  initial: SkillTagUse[];
  onClose: () => void;
  onSaved?: (tags: SavedTag[]) => void;
}) {
  const save = useSaveSkillTags(skillId);
  const [rows, setRows] = useState<Draft[]>(() =>
    initial.map((t) => ({ key: t.name, name: t.name, from: [t.name], uses: t.uses }))
  );
  const [text, setText] = useState("");
  const nextKey = useRef(0);
  const addRef = useRef<HTMLInputElement>(null);

  const add = () => {
    const names = parseTags(text, rows.map((r) => r.name));
    setRows((rs) => [...rs, ...names.map((name) => ({ key: `new-${nextKey.current++}`, name, from: [], uses: 0 }))]);
    setText("");
    addRef.current?.focus();
  };

  // What Save would write, including a tag typed but not added yet.
  const pending = parseTags(text, rows.map((r) => r.name)).map((name) => ({ key: name, name, from: [], uses: 0 }));
  const result = fold([...rows, ...pending]);
  const over = result.length - MAX_SKILL_TAGS;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation(); // this dialog can open from inside a task form
    if (over > 0 || save.isPending) return;
    save.mutate(result, {
      onSuccess: () => {
        onSaved?.(result);
        onClose();
      },
      onError: (err) => toast.error(err.message || "Couldn't save the tags"),
    });
  };

  return (
    <form onSubmit={submit} className="grid gap-4">
      <div className="grid gap-2">
        <ul className="max-h-[50vh] overflow-y-auto">
          <AnimatePresence initial={false}>
            {rows.map((r, i) => {
              const target = r.name.trim() ? rows.slice(0, i).find((o) => sameName(o.name, r.name)) : undefined;
              return (
                <motion.li
                  key={r.key}
                  layout="position"
                  variants={listItem}
                  initial="hidden"
                  animate="show"
                  exit="exit"
                  className="flex items-center gap-2 p-1"
                >
                  <Input
                    value={r.name}
                    onChange={(e) =>
                      setRows((rs) => rs.map((x) => (x.key === r.key ? { ...x, name: e.target.value } : x)))
                    }
                    // Enter would save and close the dialog in the middle of renaming.
                    onKeyDown={(e) => {
                      if (e.key !== "Enter") return;
                      e.preventDefault();
                      addRef.current?.focus();
                    }}
                    maxLength={MAX_TAG_LENGTH}
                    aria-label={`Tag ${i + 1}`}
                    className="h-8 flex-1"
                  />
                  <span
                    title={target ? `Merges into ${target.name.trim()}` : undefined}
                    className="tabular w-20 shrink-0 text-right text-xs text-subtle-foreground"
                  >
                    {target ? "will merge" : r.uses > 0 ? `${r.uses} ${r.uses === 1 ? "task" : "tasks"}` : "not used"}
                  </span>
                  <Button
                    type="button"
                    size="icon-xs"
                    variant="ghost"
                    aria-label={`Remove tag ${r.name}`}
                    onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
                  >
                    <X />
                  </Button>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
        <div className="flex items-center gap-2 px-1">
          <Input
            ref={addRef}
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter" || !text.trim()) return;
              e.preventDefault();
              add();
            }}
            placeholder={rows.length === 0 ? "e.g. Reading, Practice, Projects" : "Add tags, separated by commas"}
            aria-label="Add tags"
            className="h-8 flex-1"
          />
          <Button type="button" size="sm" variant="outline" disabled={!text.trim()} onClick={add}>
            <Plus />
            Add
          </Button>
        </div>
      </div>

      <p className={cn("text-xs", over > 0 ? "text-warning" : "text-subtle-foreground")} aria-live="polite">
        {over > 0 ? (
          `${result.length} tags. Remove or merge ${over} to save.`
        ) : (
          <>
            <span className="tabular">
              {result.length} of {MAX_SKILL_TAGS}
            </span>
            . Give two tags the same name to merge them. A removed tag comes off its tasks; their time stays.
          </>
        )}
      </p>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" variant="brand" disabled={over > 0 || save.isPending}>
          {save.isPending && <Loader2 className="animate-spin" />}
          Save tags
        </Button>
      </DialogFooter>
    </form>
  );
}
