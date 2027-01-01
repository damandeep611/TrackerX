"use client";

import { useState, type ReactNode } from "react";
import { motion } from "motion/react";
import { Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { RollingText } from "@/components/ui/metric";
import { Segmented } from "@/components/ui/segmented";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatDuration } from "@/lib/duration";
import {
  dayMonth,
  daysInWords,
  finishDate,
  hoursInWords,
  MAX_PLAN_MINUTES,
  MIN_PLAN_MINUTES,
  paceInWords,
  planDates,
  planFinish,
  sessionsWithin,
  skillForecast,
  type PlanRhythm,
  type SkillForecast,
} from "@/lib/forecast";
import { type SkillHistory, type SkillInsights } from "@/lib/insights";
import { ease } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { SkillTask } from "@/types/skillDashboardTypes";
import { useFocusedTask } from "../tracker/task-focus";
import { ForecastChart, type Ahead } from "./ForecastChart";
import { LogTimeControl } from "./LogTimeControl";
import { tagFocus, titleFocus, UNTAGGED } from "./SkillSideCards";

type Tab = "forecast" | "plan";
const HOLD_LABEL = { hold: "On hold", abandoned: "Abandoned" } as const;

/**
 * Top of the skill page: the chart beside two tabs. Forecast reads the recent pace;
 * Plan a finish sets time and how often, or works back from a date. A skill with no
 * time for more than 10 days has neither, only when it stopped and a way back in.
 */
export function ForecastCard({
  skillId,
  targetHours,
  color,
  insights,
  tasks,
  tagColor,
}: {
  skillId: string;
  targetHours: number;
  color: string;
  insights: SkillInsights & SkillHistory;
  tasks: SkillTask[];
  tagColor: (tag: string) => string;
}) {
  const [tab, setTab] = useState<Tab>("forecast");
  const [minutes, setMinutes] = useState(60);
  const [rhythm, setRhythm] = useState<PlanRhythm>(5);

  const { today, totalMinutes } = insights;
  const forecast = skillForecast({ today, totalMinutes, targetHours, lastLogged: insights.lastLogged, pace: insights.pace });
  const canPlan = forecast.state === "active" || forecast.state === "new";
  const planning = canPlan && tab === "plan";
  const remaining = forecast.state === "reached" ? 0 : forecast.remainingMinutes;
  const plan = planFinish(remaining, minutes, rhythm, today);
  const lit = useLitHours(insights, tagColor, color);

  const weekOf = (days: number | null) => (days === null ? null : Math.ceil(days / 7));
  let ahead: Ahead;
  if (planning) {
    ahead = {
      kind: "weeks",
      weeklyMinutes: minutes * rhythm,
      totalAt: (n) => totalMinutes + sessionsWithin(n * 7, rhythm, today) * minutes,
      finishWeek: weekOf(plan.days),
      hint: "with this plan",
    };
  } else if (forecast.state === "active") {
    const { weeklyMinutes } = forecast;
    ahead = {
      kind: "weeks",
      weeklyMinutes,
      totalAt: (n) => totalMinutes + weeklyMinutes * n,
      finishWeek: weekOf(forecast.days),
      hint: "if you keep this up",
    };
  } else if (forecast.state === "reached") ahead = null;
  else if (forecast.state === "new") ahead = { kind: "empty", label: "Starts with your first log" };
  else ahead = { kind: "empty", label: HOLD_LABEL[forecast.state], warn: true };

  return (
    <Card className="grid gap-0 p-0 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0 px-4 pt-4 pb-3 sm:px-6 sm:pt-5">
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <p className="tabular text-sm text-muted-foreground">
            <RollingText value={hoursInWords(totalMinutes)} className="text-[28px] leading-9 font-medium text-foreground" /> of{" "}
            {targetHours.toLocaleString("en-US")}h
          </p>
          {canPlan && (
            <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
              <TabsList glide aria-label="Forecast or plan">
                <TabsTrigger value="forecast">Forecast</TabsTrigger>
                <TabsTrigger value="plan">Plan a finish</TabsTrigger>
              </TabsList>
            </Tabs>
          )}
        </div>
        <ForecastChart
          history={insights}
          totalMinutes={totalMinutes}
          targetHours={targetHours}
          today={today}
          color={color}
          ahead={ahead}
          lit={lit}
        />
      </div>

      <div className="grid content-center border-t border-border px-4 py-5 sm:px-6 lg:border-t-0 lg:border-l">
        <motion.div
          key={planning ? "plan" : forecast.state}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: ease.out }}
        >
          {planning ? (
            <PlanPanel
              remaining={remaining}
              today={today}
              plan={plan}
              minutes={minutes}
              rhythm={rhythm}
              onMinutes={setMinutes}
              onRhythm={setRhythm}
            />
          ) : (
            <ForecastPanel forecast={forecast} today={today} targetHours={targetHours} totalMinutes={totalMinutes} skillId={skillId} tasks={tasks} onPlan={() => setTab("plan")} />
          )}
        </motion.div>
      </div>
    </Card>
  );
}

/** The hours of the task or tag being pointed at, by the end of each week. */
function useLitHours(history: SkillHistory, tagColor: (tag: string) => string, color: string) {
  const focused = useFocusedTask();
  if (!focused) return null;
  const totals = Array<number>(history.weeks.length).fill(0);
  let found: string | null = null;
  for (const part of history.parts) {
    const tags = part.tags.length ? part.tags : [UNTAGGED];
    const tag = tags.find((t) => tagFocus(t) === focused);
    if (!tag && titleFocus(part.title) !== focused) continue;
    found ??= tag ?? tags[0];
    // A task's time is shared evenly across its tags, as in Time by tag.
    const share = tag ? 1 / tags.length : 1;
    let sum = part.before;
    part.weeks.forEach((m, i) => {
      sum += m;
      totals[i] += sum * share;
    });
  }
  if (found === null) return null;
  return { totals, color: found === UNTAGGED ? color : tagColor(found) };
}

/** "73 days to go" and the date, the same for a forecast and a plan. */
function Finish({ label, days, date, today, far }: { label: string; days: number | null; date: string | null; today: string; far: ReactNode }) {
  const words = days === null ? null : daysInWords(days);
  return (
    <>
      <p className="text-sm text-muted-foreground">{label}</p>
      {words && date ? (
        <>
          <p className="mt-1 flex items-baseline gap-2.5">
            <RollingText value={words.value} className="tabular text-5xl leading-[1.15] font-medium tracking-tight text-foreground" />
            <span className="text-[15px] text-muted-foreground">{words.unit} to go</span>
          </p>
          <p className="mt-1 text-sm text-foreground">
            Done around <RollingText value={finishDate(date, today)} className="font-semibold" />
          </p>
        </>
      ) : (
        <>
          <p className="mt-1 text-2xl leading-tight font-semibold tracking-tight text-foreground">More than 5 years to go</p>
          <p className="mt-2 text-sm text-muted-foreground">{far}</p>
        </>
      )}
    </>
  );
}

function ForecastPanel({
  forecast,
  today,
  targetHours,
  totalMinutes,
  skillId,
  tasks,
  onPlan,
}: {
  forecast: SkillForecast;
  today: string;
  targetHours: number;
  totalMinutes: number;
  skillId: string;
  tasks: SkillTask[];
  onPlan: () => void;
}) {
  if (forecast.state === "reached") {
    return (
      <Message title={`All ${targetHours.toLocaleString("en-US")}h done`}>
        {forecast.overMinutes > 0
          ? `And ${hoursInWords(forecast.overMinutes)} on top. Time you log still counts.`
          : "Time you log from here still counts."}
      </Message>
    );
  }
  if (forecast.state === "new") {
    return (
      <Message title="No forecast yet">
        Log time on a task and a finish date shows up here. Until then, see what it would take.
        <Button variant="outline" size="sm" onClick={onPlan} className="mt-4 flex">
          Plan a finish
        </Button>
      </Message>
    );
  }
  if (forecast.state !== "active") {
    // The one in progress, else the first open one.
    const next = tasks.find((t) => t.status === "in_progress") ?? tasks.find((t) => t.status === "todo");
    return (
      <>
        <span className="inline-flex h-6 items-center rounded-full bg-warning-soft px-2.5 text-xs font-medium text-warning">{HOLD_LABEL[forecast.state]}</span>
        <Message title={`Nothing logged for ${forecast.quietDays} days`} className="mt-3.5">
          You {forecast.state === "hold" ? "paused" : "stopped"} at {hoursInWords(totalMinutes)} on {dayMonth(forecast.lastLogged)}. The
          forecast comes back as soon as you log time.
        </Message>
        {next ? (
          <div className="mt-5 space-y-2">
            <p className="line-clamp-2 text-[13px] text-muted-foreground">
              Pick up <span className="text-foreground">{next.title}</span>
            </p>
            <LogTimeControl skillId={skillId} taskId={next.id} taskTitle={next.title} disabled={next.id.startsWith("temp-")} />
          </div>
        ) : (
          <p className="mt-5 text-[13px] text-muted-foreground">Add a task below to pick it up again.</p>
        )}
      </>
    );
  }
  const { weeklyMinutes, remainingMinutes, days, date, earlyDays } = forecast;
  return (
    <>
      <Finish
        label="At your current pace"
        days={days}
        date={date}
        today={today}
        far={`You log ${paceInWords(weeklyMinutes)} a week right now. Plan a finish shows what it takes to get there sooner.`}
      />
      {earlyDays !== null && days !== null && (
        <p className="mt-1.5 text-[13px] text-muted-foreground">
          An early guess, from {earlyDays === 1 ? "today's time only" : `the last ${earlyDays} days`}.
        </p>
      )}
      <dl className="mt-5 divide-y divide-border border-t border-border text-[13px]">
        {[
          ["Your pace", `${paceInWords(weeklyMinutes)} a week`],
          ["That's about", `${paceInWords(weeklyMinutes / 7)} a day`],
          ["Still to go", hoursInWords(remainingMinutes)],
        ].map(([label, value]) => (
          <div key={label} className="flex items-baseline justify-between gap-3 py-2">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="tabular text-foreground">{value}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

function Message({ title, className, children }: { title: string; className?: string; children: ReactNode }) {
  return (
    <div className={className}>
      <p className="text-2xl leading-tight font-semibold tracking-tight text-balance text-foreground">{title}</p>
      <div className="mt-2 text-sm leading-relaxed text-muted-foreground">{children}</div>
    </div>
  );
}

const RHYTHMS = [
  { value: "7", label: "Daily" },
  { value: "5", label: "Weekdays" },
  { value: "3", label: "3 a week" },
] as const;

/** The buttons move in quarter hours, landing on one from any value a date gave. */
const STEP = 15;

function PlanPanel({
  remaining,
  today,
  plan,
  minutes,
  rhythm,
  onMinutes,
  onRhythm,
}: {
  remaining: number;
  today: string;
  plan: ReturnType<typeof planFinish>;
  minutes: number;
  rhythm: PlanRhythm;
  onMinutes: (minutes: number) => void;
  onRhythm: (rhythm: PlanRhythm) => void;
}) {
  const dates = planDates(remaining, rhythm, today);
  const less = Math.max(MIN_PLAN_MINUTES, Math.ceil(minutes / STEP) * STEP - STEP);
  const more = Math.min(MAX_PLAN_MINUTES, Math.floor(minutes / STEP) * STEP + STEP);
  return (
    <>
      <Finish
        label="With this plan"
        days={plan.days}
        date={plan.date}
        today={today}
        far="Try more time each day, or go more often."
      />
      <p className="mt-1 text-[13px] text-muted-foreground">
        <span className="tabular">{plan.sessions.toLocaleString("en-US")}</span> {plan.sessions === 1 ? "session" : "sessions"}, starting tomorrow
      </p>

      <div className="mt-5 flex items-center justify-between gap-3">
        <span className="text-[13px] text-muted-foreground">Each time</span>
        <div className="flex items-center gap-1">
          <Button size="icon-sm" variant="secondary" aria-label="Less time" disabled={minutes <= MIN_PLAN_MINUTES} onClick={() => onMinutes(less)}>
            <Minus />
          </Button>
          <span className="tabular flex w-20 justify-center text-sm font-medium text-foreground" aria-live="polite">
            <RollingText value={formatDuration(minutes)} />
          </span>
          <Button size="icon-sm" variant="secondary" aria-label="More time" disabled={minutes >= MAX_PLAN_MINUTES} onClick={() => onMinutes(more)}>
            <Plus />
          </Button>
        </div>
      </div>
      <Segmented
        className="mt-3"
        label="How often"
        value={String(rhythm) as (typeof RHYTHMS)[number]["value"]}
        options={RHYTHMS}
        onChange={(v) => onRhythm(Number(v) as PlanRhythm)}
      />

      {dates.length > 0 && (
        <>
          <p className="mt-5 mb-2 text-[13px] text-muted-foreground">Or finish by</p>
          <div className="flex flex-wrap gap-1.5">
            {dates.map((d) => {
              const on = d.minutes === minutes;
              return (
                <button
                  key={d.date}
                  type="button"
                  aria-pressed={on}
                  onClick={() => onMinutes(d.minutes)}
                  className={cn(
                    "h-7 rounded-full px-2.5 text-xs whitespace-nowrap transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring",
                    on ? "bg-foreground text-background" : "bg-surface-3 text-foreground hover:bg-border-strong"
                  )}
                >
                  {dayMonth(d.date)}
                  {d.date.slice(0, 4) !== today.slice(0, 4) && ` ${d.date.slice(0, 4)}`}{" "}
                  <span className={cn("tabular", !on && "text-muted-foreground")}>{formatDuration(d.minutes)}</span>
                </button>
              );
            })}
          </div>
        </>
      )}
    </>
  );
}
