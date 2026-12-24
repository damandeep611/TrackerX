"use client";

import type { ReactNode } from "react";
import { BarChart3, Pencil, Tag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardFooter, CardHeader, CardTitle, Well } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/metric";
import { formatDuration } from "@/lib/duration";
import { formatHours, type SkillInsights } from "@/lib/insights";
import { cn } from "@/lib/utils";
import type { SkillLinkedTime, SkillTask } from "@/types/skillDashboardTypes";

/** Hours in each of the last 8 weekly blocks; this week in the skill's colour. */
export function WeeksCard({ insights, color }: { insights: SkillInsights; color: string }) {
  const weeks = insights.weekly;
  const max = Math.max(...weeks.map((w) => w.minutes), 1);
  const total = weeks.reduce((s, w) => s + w.minutes, 0);
  const first = weeks[0]?.start;

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <BarChart3 />
          Last 8 weeks
        </CardTitle>
        <span className="tabular ml-auto text-xs text-muted-foreground">{formatHours(total)}</span>
      </CardHeader>
      <Well className="px-3 pt-4 pb-2.5">
        <div className="flex h-20 items-end gap-1.5" role="img" aria-label={`Hours per week, last 8 weeks: ${formatHours(total)}`}>
          {weeks.map((w, i) => {
            const last = i === weeks.length - 1;
            return (
              <div
                key={w.start}
                title={`${formatHours(w.minutes)}`}
                className="min-h-0.5 flex-1 rounded-t-[4px]"
                style={{
                  height: `${(w.minutes / max) * 100}%`,
                  background: last ? color : "var(--border-strong)",
                }}
              />
            );
          })}
        </div>
        <div className="mt-1.5 flex justify-between text-[11px] text-subtle-foreground">
          <span>
            {first &&
              new Date(`${first}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}
          </span>
          <span>this week</span>
        </div>
      </Well>
    </Card>
  );
}

/** Logged time split by tag (a task's time is shared evenly across its tags), linked Today time included. */
export function TagsCard({
  tasks,
  linked,
  color,
  onEdit,
}: {
  tasks: SkillTask[];
  linked: SkillLinkedTime[];
  color: string;
  /** Opens the tag editor. */
  onEdit: () => void;
}) {
  const rows = timeByTag(tasks, linked);
  const max = Math.max(...rows.map((r) => r.minutes), 0);
  const total = rows.reduce((a, r) => a + r.minutes, 0);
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
      <Well className="space-y-2.5 py-3">
        {rows.map((r) => (
          <div key={r.label} className="space-y-1">
            <div className="flex items-baseline justify-between gap-3 text-xs">
              <span className="truncate text-foreground">{r.label}</span>
              <span className="tabular shrink-0 text-muted-foreground">
                {formatDuration(Math.round(r.minutes))}
                <span className="text-subtle-foreground"> · {Math.round((r.minutes / total) * 100)}%</span>
              </span>
            </div>
            <ProgressBar value={r.minutes} max={max} color={color} label={`${r.label} share`} />
          </div>
        ))}
      </Well>
      <CardFooter>A task&apos;s time is split evenly across its tags</CardFooter>
    </Card>
  );
}

function timeByTag(tasks: SkillTask[], linked: SkillLinkedTime[]) {
  const totals = new Map<string, number>();
  for (const t of tasks) {
    if (!t.minutes) continue;
    const tags = t.tags.length ? t.tags : ["Untagged"];
    for (const tag of tags) totals.set(tag, (totals.get(tag) ?? 0) + t.minutes / tags.length);
  }
  for (const l of linked) totals.set(l.tag ?? "Untagged", (totals.get(l.tag ?? "Untagged") ?? 0) + l.minutes);
  const sorted = [...totals].sort((a, b) => b[1] - a[1]);
  const top = sorted.slice(0, 4).map(([label, minutes]) => ({ label, minutes }));
  const rest = sorted.slice(4).reduce((a, [, m]) => a + m, 0);
  return rest > 0 ? [...top, { label: "Other tags", minutes: rest }] : top;
}

/** Opacity steps of the skill colour for the "where the hours went" bar, strongest first. */
const SHADES = [1, 0.7, 0.5, 0.34, 0.22];

/**
 * One bar split by task (the four with the most time, then the rest), with a
 * legend under it. The last part of the skill's progress card.
 */
export function HoursSplit({
  tasks,
  linked,
  color,
  className,
  children,
}: {
  tasks: SkillTask[];
  /** Today tasks linked to the skill, listed beside its own tasks (same title = one part). */
  linked: SkillLinkedTime[];
  color: string;
  className?: string;
  children?: ReactNode;
}) {
  const byTitle = new Map<string, { id: string; title: string; minutes: number }>();
  for (const t of [...tasks, ...linked]) {
    if (t.minutes <= 0) continue;
    const id = t.title.trim().toLowerCase();
    const row = byTitle.get(id);
    if (row) row.minutes += t.minutes;
    else byTitle.set(id, { id, title: t.title, minutes: t.minutes });
  }
  const withTime = [...byTitle.values()].sort((a, b) => b.minutes - a.minutes);
  if (withTime.length === 0) return null;
  const top = withTime.slice(0, withTime.length > 5 ? 4 : 5);
  const rest = withTime.slice(top.length);
  const parts = [
    ...top.map((t) => ({ key: t.id, label: t.title, minutes: t.minutes })),
    ...(rest.length > 0
      ? [{ key: "rest", label: `${rest.length} other task${rest.length === 1 ? "" : "s"}`, minutes: rest.reduce((s, t) => s + t.minutes, 0) }]
      : []),
  ];
  const total = parts.reduce((s, p) => s + p.minutes, 0);

  return (
    <div className={cn("min-w-0 px-2.5 pt-1 pb-2", className)}>
      <div className="mb-2.5 flex items-baseline gap-3">
        <h2 className="flex-1 text-sm font-medium text-foreground">{children ?? `Where the ${formatHours(total)} went`}</h2>
        <span className="text-xs text-subtle-foreground">by task</span>
      </div>
      <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full" role="img" aria-label="Logged time by task">
        {parts.map((p, i) => (
          <div key={p.key} title={`${p.label}: ${formatDuration(p.minutes)}`} style={{ flex: p.minutes, background: color, opacity: SHADES[i] }} />
        ))}
      </div>
      <ul className="mt-2.5 flex flex-wrap gap-x-4.5 gap-y-1.5">
        {parts.map((p, i) => (
          <li key={p.key} className="flex min-w-0 items-center gap-1.5 text-[13px] text-muted-foreground">
            <span className="size-2 shrink-0 rounded-[3px]" style={{ background: color, opacity: SHADES[i] }} aria-hidden />
            <span className="min-w-0 max-w-56 truncate">{p.label}</span>
            <span className="tabular text-foreground">{formatDuration(p.minutes)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
