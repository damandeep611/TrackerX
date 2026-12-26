"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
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
import { Input, Textarea } from "@/components/ui/input";
import { Chip } from "@/components/ui/chip";
import { Label } from "@/components/ui/label";
import { useAddSkillCard } from "@/hooks/useSkills";
import { IconBadge } from "@/components/ui/icon-badge";
import { errorText } from "@/lib/action-result";
import { DEFAULT_SKILL_COLOR } from "@/lib/skill-colors";
import type { ItemIconKey } from "@/lib/item-icons";
import { ColorPicker, IconPicker } from "../IconPicker";
import { TagListField } from "../skill-page/TagListField";

const TARGET_PRESETS = [20, 50, 100, 500];

const EMPTY = {
  skillName: "",
  category: "",
  targetHours: "50",
  skillColor: DEFAULT_SKILL_COLOR as string,
  icon: "target" as ItemIconKey,
  description: "",
  tags: [] as string[],
};

export function AddSkillDialog({
  open,
  onOpenChange,
  categories,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Existing categories, offered as one-click chips. */
  categories: string[];
}) {
  const [form, setForm] = useState(EMPTY);
  const addSkill = useAddSkillCard();
  const set = <K extends keyof typeof EMPTY>(key: K, value: (typeof EMPTY)[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const target = Number(form.targetHours);
  const valid =
    form.skillName.trim() !== "" &&
    form.category.trim() !== "" &&
    Number.isFinite(target) &&
    target >= 1;

  const close = (next: boolean) => {
    if (addSkill.isPending) return;
    onOpenChange(next);
    if (!next) setForm(EMPTY);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    try {
      await addSkill.mutateAsync({
        skillName: form.skillName.trim(),
        category: form.category.trim(),
        targetHours: Math.floor(target),
        skillColor: form.skillColor,
        icon: form.icon,
        description: form.description.trim() || undefined,
        tags: form.tags,
      });
      toast.success(`${form.skillName.trim()} added`);
      onOpenChange(false);
      setForm(EMPTY);
    } catch (err) {
      toast.error(errorText(err, "Couldn't add the skill. Please try again."));
    }
  };

  const shownCategories = categories.slice(0, 6);

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent>
        <DialogHeader className="flex-row items-center gap-3 text-left">
          <IconBadge icon={form.icon} color={form.skillColor} size="lg" />
          <div className="grid gap-1">
            <DialogTitle>New skill</DialogTitle>
            <DialogDescription>Pick something to get better at and set a target.</DialogDescription>
          </div>
        </DialogHeader>

        <form onSubmit={submit} className="grid gap-5">
          <div className="grid gap-2">
            <Label htmlFor="skill-name">Name</Label>
            <Input
              id="skill-name"
              autoFocus
              value={form.skillName}
              onChange={(e) => set("skillName", e.target.value)}
              placeholder="e.g. Rust, Spanish, Guitar"
              maxLength={100}
              required
            />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="skill-category">Category</Label>
            <Input
              id="skill-category"
              value={form.category}
              onChange={(e) => set("category", e.target.value)}
              placeholder="e.g. Programming"
              maxLength={60}
              required
            />
            {shownCategories.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {shownCategories.map((c) => (
                  <Chip key={c} active={form.category === c} onClick={() => set("category", c)}>
                    {c}
                  </Chip>
                ))}
              </div>
            )}
          </div>

          <div className="grid gap-2">
            <Label htmlFor="skill-target">Target hours</Label>
            <div className="flex flex-wrap items-center gap-1.5">
              <Input
                id="skill-target"
                type="number"
                inputMode="numeric"
                min={1}
                max={100000}
                value={form.targetHours}
                onChange={(e) => set("targetHours", e.target.value)}
                className="tabular w-24"
                required
              />
              {TARGET_PRESETS.map((h) => (
                <Chip key={h} active={target === h} onClick={() => set("targetHours", String(h))}>
                  {h}h
                </Chip>
              ))}
            </div>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="skill-tags">
              Tags <span className="font-normal text-muted-foreground">(optional, you can edit them later)</span>
            </Label>
            <TagListField id="skill-tags" value={form.tags} onChange={(tags) => set("tags", tags)} />
          </div>

          <IconPicker value={form.icon} onChange={(icon) => set("icon", icon)} color={form.skillColor} />
          <ColorPicker value={form.skillColor} onChange={(c) => set("skillColor", c)} />

          <div className="grid gap-2">
            <Label htmlFor="skill-description">
              Notes <span className="font-normal text-muted-foreground">(optional)</span>
            </Label>
            <Textarea
              id="skill-description"
              rows={2}
              value={form.description}
              onChange={(e) => set("description", e.target.value)}
              placeholder="Why it matters, what done looks like…"
              maxLength={1000}
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => close(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="brand" disabled={!valid || addSkill.isPending}>
              {addSkill.isPending && <Loader2 className="animate-spin" />}
              Create skill
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
