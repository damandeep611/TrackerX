"use client";

import { memo, useState, type CSSProperties, type PointerEvent } from "react";
import Link, { useLinkStatus } from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { Loader2, Plus, Sprout } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { IconBadge } from "@/components/ui/icon-badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useDrawIn } from "@/hooks/useDrawIn";
import type { SkillListItem } from "@/hooks/useSkills";
import { finishDate, hoursInWords, paceInWords, skillForecast, type SkillForecast } from "@/lib/forecast";
import { daysBetween, type DashboardInsights, type SkillActivity } from "@/lib/insights";
import { layoutTransition, listItem, stagger } from "@/lib/motion";
import { minutesByWeek, skillTicks } from "@/lib/overview";
import { cn } from "@/lib/utils";

/** Weeks in the small bars. */
const WEEKS = 8;

const GROUPS = [
  { value: "active", label: "Active", states: ["active", "new"] },
  { value: "hold", label: "On hold", states: ["hold", "abandoned"] },
  { value: "reached", label: "Finished", states: ["reached"] },
] as const satisfies { value: string; label: string; states: SkillForecast["state"][] }[];
type Filter = "all" | (typeof GROUPS)[number]["value"];

const groupOf = (state: SkillForecast["state"]) =>
  GROUPS.find((g) => (g.states as readonly string[]).includes(state))!.value;

/**
 * Every skill as a card: this week, the total on a ruler toward the target, its last
 * weeks and when it gets there. Pointing at one tells the page (`onPoint`), which shows
 * its hours in the charts.
 */
export const SkillList = memo(function SkillList({
  skills,
  insights,
  onPoint,
  onAddSkill,
}: {
  skills: SkillListItem[];
  insights: DashboardInsights;
  onPoint: (skillId: string | null) => void;
  onAddSkill: () => void;
}) {
  const [picked, setPicked] = useState<Filter>("all");

  const rows = skills.map((skill) => {
    const activity = insights.skills[skill.id];
    const totalMinutes = Math.round(skill.currentHours * 60);
    const forecast = skillForecast({
      today: insights.today,
      totalMinutes,
      targetHours: skill.targetHours,
      lastLogged: activity?.lastLogged ?? null,
      pace: activity?.pace ?? { weeklyMinutes: 0, runDays: 0 },
    });
    return { skill, activity, totalMinutes, forecast, group: groupOf(forecast.state) };
  });
  const groups = GROUPS.map((g) => ({ ...g, rows: rows.filter((r) => r.group === g.value) })).filter((g) => g.rows.length > 0);
  // A tab whose last skill left it is gone, so show them all again.
  const filter = groups.some((g) => g.value === picked) ? picked : "all";
  // What you're working on first, then what is waiting, then what is done.
  const visible = groups.flatMap((g) => (filter === "all" || filter === g.value ? g.rows : []));

  const point = (e: PointerEvent) => {
    if (e.pointerType === "touch") return;
    const id = (e.target as HTMLElement).closest<HTMLElement>("[data-skill]")?.dataset.skill;
    // Between two cards the last one stays lit.
    if (id) onPoint(id);
  };

  if (skills.length === 0) {
    return (
      <section>
        <h2 className="sr-only">Skills</h2>
        <EmptyState
          icon={<Sprout />}
          title="No skills yet"
          description="Add a skill you want to get better at, set a target in hours, and start logging time against it."
          action={
            <Button variant="brand" onClick={onAddSkill}>
              <Plus />
              Add your first skill
            </Button>
          }
        />
      </section>
    );
  }

  return (
    <section aria-labelledby="overview-skills">
      <div className="mb-3 flex min-h-9 flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id="overview-skills" className="text-[15px] font-semibold text-foreground">
          Skills
        </h2>
        {groups.length > 1 && (
          <Tabs value={filter} onValueChange={(v) => setPicked(v as Filter)}>
            <TabsList glide>
              <TabsTrigger value="all" className="px-2.5">
                All <span className="tabular text-xs text-subtle-foreground">{rows.length}</span>
              </TabsTrigger>
              {groups.map((g) => (
                <TabsTrigger key={g.value} value={g.value} className="px-2.5">
                  {g.label} <span className="tabular text-xs text-subtle-foreground">{g.rows.length}</span>
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        )}
      </div>
      <motion.ul
        variants={stagger(0.04)}
        initial="hidden"
        animate="show"
        className="@container grid gap-2.5"
        onPointerOver={point}
        onPointerLeave={() => onPoint(null)}
      >
        <AnimatePresence mode="popLayout" initial={false}>
          {visible.map(({ skill, activity, totalMinutes, forecast }) => (
            <motion.li key={skill.id} layout="position" variants={listItem} exit="exit" transition={layoutTransition} className="min-w-0">
              <Link
                href={`/dashboard/skills/${skill.slug}`}
                data-skill={skill.id}
                onFocus={(e) => e.currentTarget.matches(":focus-visible") && onPoint(skill.id)}
                onBlur={() => onPoint(null)}
                className="group block rounded-2xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
              >
                <SkillCardBody
                  skill={skill}
                  activity={activity}
                  totalMinutes={totalMinutes}
                  forecast={forecast}
                  today={insights.today}
                />
              </Link>
            </motion.li>
          ))}
        </AnimatePresence>
      </motion.ul>
    </section>
  );
});

/** Inside the <Link>, so it can show that the skill page is loading. */
function SkillCardBody({
  skill,
  activity,
  totalMinutes,
  forecast,
  today,
}: {
  skill: SkillListItem;
  activity?: SkillActivity;
  totalMinutes: number;
  forecast: SkillForecast;
  today: string;
}) {
  const { pending } = useLinkStatus();
  const weeks = minutesByWeek(activity?.days ?? {}, today, WEEKS);
  const waiting = forecast.state === "hold" || forecast.state === "abandoned";

  return (
    <div
      aria-busy={pending}
      style={{ "--skill": skill.skillColor } as CSSProperties}
      className={cn(
        "relative grid grid-cols-[minmax(0,1fr)_auto] items-end gap-x-6 gap-y-3 overflow-hidden rounded-2xl border border-border bg-card px-4 py-3.5 shadow-panel transition-[border-color,background-color] duration-200 @lg:grid-cols-[minmax(0,1fr)_9.75rem] @lg:gap-x-7 @lg:px-5 @lg:py-4",
        "group-hover:border-[color-mix(in_oklab,var(--skill)_55%,var(--border))] group-hover:bg-[color-mix(in_oklab,var(--skill)_5%,var(--card))]",
        "group-focus-visible:border-[color-mix(in_oklab,var(--skill)_55%,var(--border))]"
      )}
    >
      <div className="col-span-2 flex items-center gap-3 @lg:col-span-1">
        <IconBadge icon={skill.icon} hints={[skill.skillName, skill.category]} color={skill.skillColor} />
        <div className="min-w-0 flex-1">
          <h3 className="flex items-center gap-1.5 text-[15px] leading-snug font-semibold text-foreground">
            <span className="truncate">{skill.skillName}</span>
            {pending && <Loader2 className="size-3.5 shrink-0 animate-spin text-muted-foreground" aria-label="Opening" />}
          </h3>
          <p className={cn("truncate text-xs", waiting ? "text-warning" : "text-muted-foreground")}>
            {lately(forecast, weeks[WEEKS - 1], activity?.lastLogged, today)}
          </p>
        </div>
        <p className="tabular shrink-0 whitespace-nowrap text-subtle-foreground">
          <span className="text-xl font-medium text-foreground">
            {/* The target carries the unit: "62.5 / 100h". */}
            {totalMinutes >= 60 || totalMinutes === 0 ? hoursInWords(totalMinutes).replace(/[hm]$/, "") : hoursInWords(totalMinutes)}
          </span>{" "}
          <span className="text-sm">/ {skill.targetHours.toLocaleString("en-US")}h</span>
        </p>
      </div>
      <WeekBars weeks={weeks} dim={waiting} />
      <SkillRuler targetHours={skill.targetHours} minutes={totalMinutes} dim={waiting} />
      <p className="order-2 min-w-0 truncate text-xs text-muted-foreground @lg:order-none @lg:text-right">{finish(forecast, today)}</p>
    </div>
  );
}

/** What happened lately, under the name. */
function lately(forecast: SkillForecast, thisWeek: number, lastLogged: string | null | undefined, today: string): string {
  if (forecast.state === "hold" || forecast.state === "abandoned") return `Nothing for ${forecast.quietDays} days`;
  if (thisWeek > 0) return `${paceInWords(thisWeek)} this week`;
  if (!lastLogged) return "Nothing logged yet";
  const days = daysBetween(lastLogged, today);
  return days <= 0 ? "Logged today" : days === 1 ? "Last logged yesterday" : `Last logged ${days} days ago`;
}

/** When the target is reached, in the skill page's words. */
function finish(f: SkillForecast, today: string): string {
  switch (f.state) {
    case "reached":
      return "Target reached";
    case "new":
      return "Not started";
    case "hold":
      return "On hold";
    case "abandoned":
      return "Abandoned";
    case "active":
      if (f.date === null) return "Over 5 years away";
      return f.earlyDays === null ? `Done around ${finishDate(f.date, today)}` : `Early guess: ${finishDate(f.date, today)}`;
  }
}

/** The last 8 weeks, this one in full colour. */
function WeekBars({ weeks, dim }: { weeks: number[]; dim: boolean }) {
  const [ref, play, delay] = useDrawIn<HTMLDivElement>();
  const top = Math.max(...weeks, 60);
  return (
    <div
      ref={ref}
      role="img"
      aria-label={`Hours a week, oldest first: ${weeks.map((w) => (w > 0 ? paceInWords(w) : "0")).join(", ")}`}
      className={cn("order-3 flex h-6 w-24 items-end gap-[3px] @lg:order-none @lg:h-9 @lg:w-auto @lg:gap-1", dim && "opacity-50")}
      style={play}
    >
      {weeks.map((w, i) => (
        <span
          key={i}
          className={cn(
            "bar-in min-h-0.5 flex-1 rounded-[3px] transition-[height] duration-300",
            i === WEEKS - 1 ? "bg-(--skill)" : "bg-[color-mix(in_oklab,var(--skill)_40%,transparent)]"
          )}
          style={{ height: `${(w / top) * 100}%`, ...delay(0.1 + i * 0.03) }}
        />
      ))}
    </div>
  );
}

/** The total toward the target, as the edge of a ruler. */
function SkillRuler({ targetHours, minutes, dim }: { targetHours: number; minutes: number; dim: boolean }) {
  const { count, lit, tall } = skillTicks(targetHours, minutes);
  const [ref, play, delay] = useDrawIn<HTMLDivElement>();
  return (
    <div
      ref={ref}
      role="progressbar"
      aria-label="Progress"
      aria-valuemin={0}
      aria-valuemax={targetHours}
      aria-valuenow={Math.min(Math.round(minutes / 6) / 10, targetHours)}
      className={cn("order-1 col-span-2 flex h-4 items-end justify-between @lg:order-none @lg:col-span-1", dim && "opacity-50")}
      style={play}
    >
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className={cn("w-0.5 max-w-0.5 flex-1 rounded-full", i % tall === 0 ? "h-full" : "h-[62%]", i < lit ? "bar-in bg-(--skill)" : "bg-foreground/15")}
          style={i < lit ? delay((i / count) * 0.7) : undefined}
        />
      ))}
    </div>
  );
}
