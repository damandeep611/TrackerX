"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ChevronLeft, MoreHorizontal, Palette, Tag, Trash2 } from "lucide-react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Card, Well } from "@/components/ui/card";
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
import { RollingText, SegmentedProgress } from "@/components/ui/metric";
import { PageHeader, PageShell } from "@/components/ui/page";
import { Skeleton } from "@/components/ui/skeleton";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useSkillInsights, useSkillLinkedTime, useSkillTasks } from "@/hooks/useSkillPage";
import { useDeleteSkillCard, useUpdateSkillAppearance } from "@/hooks/useSkills";
import { IconBadge } from "@/components/ui/icon-badge";
import { errorText } from "@/lib/action-result";
import { isItemIconKey, type ItemIconKey } from "@/lib/item-icons";
import { cn } from "@/lib/utils";
import { AppearanceDialog } from "../IconPicker";
import {
  buildSkillTakeaway,
  formatDay,
  projectEta,
  splitHours,
  formatHours,
  type SkillInsights,
} from "@/lib/insights";
import type { SkillLinkedTime, SkillTask } from "@/types/skillDashboardTypes";
import { HoursSplit, TagsCard, WeeksCard } from "./SkillSideCards";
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
 * Skill page: progress (segmented bar + where the hours went), then the work card
 * (Doing / To do / Done / Sessions tabs) beside the last 8 weeks and time by tag.
 */
export default function SkillPage({ skill }: { skill: SkillMeta }) {
  const tasksQuery = useSkillTasks(skill.id);
  const insightsQuery = useSkillInsights(skill.id);
  const linkedQuery = useSkillLinkedTime(skill.id);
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
          description={insights ? buildSkillTakeaway(insights, skill.targetHours) : skill.description}
          actions={<SkillMenu skill={skill} onEditTags={() => setEditingTags(true)} />}
        />

        {insights ? (
          <ProgressCard skill={skill} insights={insights} tasks={tasks} linked={linked} />
        ) : insightsQuery.isError ? (
          <LoadError what="progress" onRetry={() => insightsQuery.refetch()} />
        ) : (
          <Skeleton className="h-32 rounded-2xl" />
        )}

        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_23.75rem]">
          <SkillWorkTabs
            skillId={skill.id}
            tasks={tasks}
            tasksState={{
              pending: tasksQuery.isPending,
              error: tasksQuery.isError,
              retry: () => tasksQuery.refetch(),
            }}
          />
          <aside className="grid min-w-0 gap-4">
            {insights ? <WeeksCard insights={insights} color={skill.skillColor} /> : <Skeleton className="h-40 rounded-2xl" />}
            <TagsCard tasks={tasks} linked={linked} color={skill.skillColor} onEdit={() => setEditingTags(true)} />
          </aside>
        </div>
        {editingTags && <TagsDialog skillId={skill.id} onClose={() => setEditingTags(false)} />}
      </PageShell>
    </TooltipProvider>
  );
}

function ProgressCard({
  skill,
  insights,
  tasks,
  linked,
}: {
  skill: SkillMeta;
  insights: SkillInsights;
  tasks: SkillTask[];
  linked: SkillLinkedTime[];
}) {
  const total = splitHours(insights.totalMinutes);
  const pct = skill.targetHours > 0 ? (insights.totalMinutes / 60 / skill.targetHours) * 100 : 0;
  const eta = projectEta(insights, skill.targetHours);
  // Milestone ticks every 20h (quarters for small targets).
  const step = skill.targetHours >= 60 ? 20 : Math.max(Math.round(skill.targetHours / 4), 1);
  const markers = Array.from({ length: Math.floor(skill.targetHours / step) }, (_, i) => (i + 1) * step);
  // "Where the hours went" joins the row on wide screens, and sits under it on narrower ones.
  const hasSplit = linked.length > 0 || tasks.some((t) => t.minutes > 0);

  const stats = [
    { label: "This week", value: formatHours(insights.last7.minutes) },
    {
      label: "Streak",
      value: `${insights.streak.current} ${insights.streak.current === 1 ? "day" : "days"}`,
    },
    {
      label: "Finish",
      value:
        eta.remainingMinutes === 0 ? "Reached" : eta.date ? formatDay(eta.date, insights.today) : "—",
    },
  ];

  return (
    <Card>
      <Well
        className={cn(
          "grid gap-5 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end sm:px-5",
          hasSplit && "xl:grid-cols-[minmax(0,1.25fr)_auto_minmax(0,1fr)] xl:items-center"
        )}
      >
        <div className="min-w-0 space-y-3">
          <div className="flex items-baseline justify-between gap-3">
            <div className="flex items-baseline gap-1">
              <span className="tabular text-[32px] leading-none font-medium text-foreground">
                <RollingText value={String(total.value)} />
              </span>
              <span className="text-sm text-muted-foreground">
                {total.unit} <span className="text-subtle-foreground">/ {skill.targetHours}h</span>
              </span>
            </div>
            <RollingText value={`${Math.min(pct, 100).toFixed(0)}%`} className="tabular text-sm text-muted-foreground" />
          </div>
          <SegmentedProgress
            value={insights.totalMinutes / 60}
            max={skill.targetHours}
            segments={48}
            height={26}
            markers={markers}
            color={skill.skillColor}
            label={`${skill.skillName} progress`}
          />
        </div>
        <dl className="grid grid-cols-3 gap-4 border-t border-border pt-3 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-6">
          {stats.map((s) => (
            <div key={s.label} className="min-w-16">
              <dt className="text-xs text-muted-foreground">{s.label}</dt>
              <dd className="tabular mt-1 text-sm text-foreground">
                <RollingText value={s.value} />
              </dd>
            </div>
          ))}
        </dl>
        {hasSplit && (
          <HoursSplit
            tasks={tasks}
            linked={linked}
            color={skill.skillColor}
            className="border-t border-border px-0 pt-4 pb-0 sm:col-span-2 xl:col-span-1 xl:border-t-0 xl:border-l xl:pt-0 xl:pl-6 xl:[&_ul]:grid xl:[&_ul]:grid-cols-2"
          />
        )}
      </Well>
    </Card>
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
