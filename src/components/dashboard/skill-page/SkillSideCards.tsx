"use client";

import { Pencil, Tag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardFooter, CardHeader, CardTitle, Well } from "@/components/ui/card";
import { RollingText } from "@/components/ui/metric";
import { useDrawIn } from "@/hooks/useDrawIn";
import { useSkillTags } from "@/hooks/useSkillPage";
import { formatDuration } from "@/lib/duration";
import type { SkillLinkedTime, SkillTask } from "@/types/skillDashboardTypes";
import { pointsAt } from "../tracker/task-focus";

/** What the chart, the tags and the task rows call the same thing while it's pointed at. */
export const titleFocus = (title: string) => `title:${title.trim().toLowerCase()}`;
export const tagFocus = (tag: string) => `tag:${tag}`;
export const UNTAGGED = "Untagged";

const TAG_COLORS = ["var(--chart-4)", "var(--chart-2)", "var(--chart-1)", "var(--chart-3)", "var(--chart-5)"];

/** A tag's colour, by its place in the skill's list: the same in the tasks, Time by tag and the chart. */
export function useTagColor(skillId: string): (tag: string) => string {
  const { data } = useSkillTags(skillId);
  return (tag) => {
    const i = (data ?? []).findIndex((t) => t.name === tag);
    return i < 0 ? "var(--muted-foreground)" : TAG_COLORS[i % TAG_COLORS.length];
  };
}

/** Logged time split by tag (a task's time is shared evenly across its tags), linked Today time included. */
export function TagsCard({
  tasks,
  linked,
  tagColor,
  onEdit,
}: {
  tasks: SkillTask[];
  linked: SkillLinkedTime[];
  tagColor: (tag: string) => string;
  /** Opens the tag editor. */
  onEdit: () => void;
}) {
  const rows = timeByTag(tasks, linked);
  const max = Math.max(...rows.map((r) => r.minutes), 0);
  const total = rows.reduce((a, r) => a + r.minutes, 0);
  const [drawRef, play, delay] = useDrawIn<HTMLDivElement>();
  if (rows.length === 0) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <Tag />
          Time by tag
        </CardTitle>
        <CardAction>
          <Button size="icon-xs" variant="ghost" aria-label="Edit tags" title="Edit tags" onClick={onEdit}>
            <Pencil />
          </Button>
        </CardAction>
      </CardHeader>
      <Well className="py-1.5">
        <div ref={drawRef} style={play}>
          {rows.map((r, i) => (
            // Pointing at a tag marks its tasks in the list.
            <div
              key={r.label}
              className="-mx-1.5 space-y-1 rounded-lg px-1.5 py-1.5 transition-colors hover:bg-surface-3/60"
              {...(r.label === OTHER_TAGS ? {} : pointsAt(tagFocus(r.label)))}
            >
              <div className="flex items-baseline justify-between gap-3 text-xs">
                <span className="flex min-w-0 items-center gap-2 text-foreground">
                  <TagDot color={tagColor(r.label)} />
                  <span className="truncate">{r.label}</span>
                </span>
                <span className="tabular shrink-0 text-muted-foreground">
                  <RollingText value={formatDuration(Math.round(r.minutes))} />
                  <span className="text-subtle-foreground"> · {Math.round((r.minutes / total) * 100)}%</span>
                </span>
              </div>
              {/* The longest fills the row, the others against it. */}
              <div aria-hidden className="flex h-2.5 justify-between pt-0.5">
                {Array.from({ length: TAG_TICKS }, (_, n) => (
                  <span
                    key={n}
                    className="bar-in w-0.5 rounded-full transition-[background-color] duration-300"
                    style={{
                      background: n < Math.max(1, Math.round((r.minutes / max) * TAG_TICKS)) ? tagColor(r.label) : "var(--border-strong)",
                      ...delay(i * 0.06 + n * 0.006),
                    }}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      </Well>
      <CardFooter>A task&apos;s time is split evenly across its tags</CardFooter>
    </Card>
  );
}

const TAG_TICKS = 48;

/** The dot before a tag's name. */
export function TagDot({ color }: { color: string }) {
  return <span aria-hidden className="size-1.5 shrink-0 rounded-full" style={{ background: color }} />;
}

const OTHER_TAGS = "Other tags";

function timeByTag(tasks: SkillTask[], linked: SkillLinkedTime[]) {
  const totals = new Map<string, number>();
  for (const t of tasks) {
    if (!t.minutes) continue;
    const tags = t.tags.length ? t.tags : [UNTAGGED];
    for (const tag of tags) totals.set(tag, (totals.get(tag) ?? 0) + t.minutes / tags.length);
  }
  for (const l of linked) totals.set(l.tag ?? UNTAGGED, (totals.get(l.tag ?? UNTAGGED) ?? 0) + l.minutes);
  const sorted = [...totals].sort((a, b) => b[1] - a[1]);
  const top = sorted.slice(0, 4).map(([label, minutes]) => ({ label, minutes }));
  const rest = sorted.slice(4).reduce((a, [, m]) => a + m, 0);
  return rest > 0 ? [...top, { label: OTHER_TAGS, minutes: rest }] : top;
}
