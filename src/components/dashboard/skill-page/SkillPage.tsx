"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ChevronLeft, MoreHorizontal, Palette, Tag, Trash2 } from "lucide-react";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader, PageShell } from "@/components/ui/page";
import { Skeleton } from "@/components/ui/skeleton";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useSkillInsights, useSkillLinkedTime, useSkillTasks } from "@/hooks/useSkillPage";
import { useDeleteSkillCard, useUpdateSkillAppearance } from "@/hooks/useSkills";
import { IconBadge } from "@/components/ui/icon-badge";
import { errorText } from "@/lib/action-result";
import { isItemIconKey, type ItemIconKey } from "@/lib/item-icons";
import { AppearanceDialog } from "../IconPicker";
import { ForecastCard } from "./ForecastCard";
import { TagsCard, useTagColor } from "./SkillSideCards";
import { SkillWorkTabs } from "./SkillWorkTabs";
import { TagsDialog } from "./TagsDialog";

export type SkillMeta = {
  id: string;
  skillName: string;
  slug: string;
  category: string;
  description: string | null;
  targetHours: number;
  skillColor: string;
  icon: string | null;
};

/**
 * Skill page: the forecast (weeks so far, when the target is reached, or a plan to
 * get there), then the tasks beside time by tag.
 */
export default function SkillPage({ skill }: { skill: SkillMeta }) {
  const tasksQuery = useSkillTasks(skill.id);
  const insightsQuery = useSkillInsights(skill.id);
  const linkedQuery = useSkillLinkedTime(skill.id);
  const tagColor = useTagColor(skill.id);
  const [editingTags, setEditingTags] = useState(false);
  const tasks = tasksQuery.data ?? [];
  const linked = linkedQuery.data ?? [];
  const insights = insightsQuery.data;

  return (
    <TooltipProvider>
      <PageShell className="max-w-none">
        <PageHeader
          eyebrow={
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-0.5 rounded-sm hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:outline-none"
            >
              <ChevronLeft className="size-3.5" aria-hidden />
              Skills
              <span className="text-subtle-foreground"> · {skill.category}</span>
            </Link>
          }
          title={
            <span className="flex items-center gap-2.5">
              <IconBadge icon={skill.icon} hints={[skill.skillName, skill.category]} color={skill.skillColor} />
              <span className="truncate">{skill.skillName}</span>
            </span>
          }
          description={skill.description}
          actions={<SkillMenu skill={skill} onEditTags={() => setEditingTags(true)} />}
        />

        {insights ? (
          <ForecastCard
            skillId={skill.id}
            targetHours={skill.targetHours}
            color={skill.skillColor}
            insights={insights}
            tasks={tasks}
            tagColor={tagColor}
          />
        ) : insightsQuery.isError ? (
          <LoadError what="progress" onRetry={() => insightsQuery.refetch()} />
        ) : (
          <Skeleton className="h-96 rounded-2xl" />
        )}

        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <SkillWorkTabs
            skillId={skill.id}
            tasks={tasks}
            tagColor={tagColor}
            tasksState={{
              pending: tasksQuery.isPending,
              error: tasksQuery.isError,
              retry: () => tasksQuery.refetch(),
            }}
          />
          <aside className="grid min-w-0 gap-4">
            <TagsCard tasks={tasks} linked={linked} tagColor={tagColor} onEdit={() => setEditingTags(true)} />
          </aside>
        </div>
        {editingTags && <TagsDialog skillId={skill.id} onClose={() => setEditingTags(false)} />}
      </PageShell>
    </TooltipProvider>
  );
}

function SkillMenu({ skill, onEditTags }: { skill: SkillMeta; onEditTags: () => void }) {
  const router = useRouter();
  const deleteSkill = useDeleteSkillCard();
  const updateAppearance = useUpdateSkillAppearance();
  const [confirm, setConfirm] = useState(false);
  const [editing, setEditing] = useState(false);
  const currentIcon: ItemIconKey = isItemIconKey(skill.icon) ? skill.icon : "target";

  const onSaveAppearance = async ({ icon, color }: { icon: ItemIconKey; color?: string }) => {
    try {
      await updateAppearance.mutateAsync({ id: skill.id, icon, skillColor: color ?? skill.skillColor });
      router.refresh();
    } catch (e) {
      toast.error(errorText(e, "Couldn't save. Please try again."));
      throw new Error("save failed");
    }
  };

  const onDelete = async () => {
    try {
      await deleteSkill.mutateAsync(skill.id);
      toast.success(`${skill.skillName} deleted`);
      router.push("/dashboard");
    } catch (e) {
      toast.error(errorText(e, "Couldn't delete the skill. Please try again."));
      setConfirm(false);
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="icon" aria-label="Skill options">
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem onSelect={() => setEditing(true)}>
            <Palette />
            Icon &amp; color
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onEditTags}>
            <Tag />
            Edit tags
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onSelect={() => setConfirm(true)}>
            <Trash2 />
            Delete skill
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {editing && (
        <AppearanceDialog
          onOpenChange={setEditing}
          title={`${skill.skillName}: icon & color`}
          initialIcon={currentIcon}
          initialColor={skill.skillColor}
          onSave={onSaveAppearance}
        />
      )}

      <Dialog open={confirm} onOpenChange={(o) => !deleteSkill.isPending && setConfirm(o)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete {skill.skillName}?</DialogTitle>
            <DialogDescription>
              All of its tasks and logged time are removed for good. Linked tasks on Today keep their time but lose the link.
              This can&apos;t be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirm(false)} disabled={deleteSkill.isPending}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={onDelete} disabled={deleteSkill.isPending}>
              Delete skill
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function LoadError({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <EmptyState
      compact
      icon={<AlertCircle />}
      title={`Couldn't load ${what}`}
      action={
        <Button variant="outline" size="sm" onClick={onRetry}>
          Try again
        </Button>
      }
    />
  );
}
