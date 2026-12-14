"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { AnimatePresence, motion, useInView, useReducedMotion } from "motion/react";
import { BarChart3, Check, Code2, Flag } from "lucide-react";
import { formatDuration } from "@/lib/duration";
import { ease } from "@/lib/motion";
import { cn } from "@/lib/utils";

const CYCLE_MS = 6000;
const FILL_MS = 2200;
const TICK_MS = 50;

const FEATURES = [
  {
    id: "skills",
    title: "Skills",
    tag: "for what you practise",
    body: "Give it an hour target, like 100 hours of Rust. Log your sessions, and your pace over the last four weeks gives you a date you can trust.",
  },
  {
    id: "sandboxes",
    title: "Sandboxes",
    tag: "for what you build",
    body: "One project, one target, and a milestone you name every 20 hours, so a long build has places to arrive.",
  },
  {
    id: "overview",
    title: "Overview",
    tag: "for the honest picture",
    body: "Hours per day against your two-week average, and thirteen weeks at a glance. A light day looks light.",
  },
] as const;

/** Whole minutes from hours, rounded to 5 so the counting reads calmly. */
const hm = (hours: number) => formatDuration(Math.round((hours * 60) / 5) * 5);

/**
 * "Over the weeks": Skills, Sandboxes and Overview as a list on the left and a small
 * animated panel on the right. Moves on every 6s while in view; hover or focus pauses it.
 */
export function OverTheWeeks() {
  const ref = useRef<HTMLElement>(null);
  const inView = useInView(ref, { amount: 0.4 });
  const reduce = useReducedMotion();
  const [{ active, ms }, setCycle] = useState({ active: 0, ms: 0 });
  const [paused, setPaused] = useState(false);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);

  const running = inView && !paused && !reduce;
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      setCycle((c) =>
        c.ms + TICK_MS < CYCLE_MS ? { ...c, ms: c.ms + TICK_MS } : { active: (c.active + 1) % FEATURES.length, ms: 0 }
      );
    }, TICK_MS);
    return () => clearInterval(id);
  }, [running]);

  const pick = (i: number) => setCycle({ active: i, ms: 0 });
  const onKey = (e: KeyboardEvent) => {
    const step = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (active + step + FEATURES.length) % FEATURES.length;
    pick(next);
    tabs.current[next]?.focus();
  };

  const fill = reduce ? 1 : Math.min(1, ms / FILL_MS);
  const t = 1 - Math.pow(1 - fill, 3);
  const feature = FEATURES[active];

  return (
    <section
      ref={ref}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setPaused(false);
      }}
      className="grid items-center gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:gap-[72px]"
    >
      <div className="max-w-[480px]">
        <h2 className="font-serif text-[32px] leading-[1.1] tracking-[-0.02em] text-foreground sm:text-[40px]">
          Your days add up to something.
        </h2>
        <p className="mt-4 text-muted-foreground">
          Today is for the day. These three are for the long run: what you practise, what you build, and an honest
          picture of both.
        </p>
        <div role="tablist" aria-label="Over the weeks" aria-orientation="vertical" className="mt-9 flex flex-col" onKeyDown={onKey}>
          {FEATURES.map((f, i) => {
            const on = i === active;
            return (
              <button
                key={f.id}
                ref={(el) => {
                  tabs.current[i] = el;
                }}
                type="button"
                role="tab"
                id={`weeks-tab-${f.id}`}
                aria-selected={on}
                aria-controls="weeks-panel"
                tabIndex={on ? 0 : -1}
                onClick={() => pick(i)}
                className="group/tab relative rounded-lg py-4 pl-[22px] text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
              >
                <span aria-hidden className="absolute top-3.5 bottom-3.5 left-0 w-0.5 overflow-hidden rounded-full bg-border">
                  <span
                    className="block w-full bg-brand"
                    style={{ height: on ? `${reduce ? 100 : (ms / CYCLE_MS) * 100}%` : "0%" }}
                  />
                </span>
                <span className="flex flex-wrap items-baseline gap-x-3">
                  <span
                    className={cn(
                      "font-serif text-2xl transition-colors duration-300",
                      on ? "text-foreground" : "text-muted-foreground group-hover/tab:text-foreground"
                    )}
                  >
                    {f.title}
                  </span>
                  <span className={cn("text-[15px] transition-colors duration-300", on ? "text-muted-foreground" : "text-subtle-foreground")}>
                    {f.tag}
                  </span>
                </span>
                <span
                  className={cn(
                    "grid transition-[grid-template-rows] duration-400 ease-[cubic-bezier(0.22,1,0.36,1)]",
                    on ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
                  )}
                >
                  <span className="overflow-hidden">
                    <span className="block pt-1.5 text-base text-muted-foreground">{f.body}</span>
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div id="weeks-panel" role="tabpanel" aria-labelledby={`weeks-tab-${feature.id}`} className="min-w-0">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={feature.id}
            initial={{ opacity: 0, y: 10, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.35, ease: ease.out }}
            aria-hidden
          >
            {active === 0 && <SkillPanel t={t} />}
            {active === 1 && <SandboxPanel t={t} />}
            {active === 2 && <OverviewPanel t={t} />}
          </motion.div>
        </AnimatePresence>
      </div>
    </section>
  );
}

function Panel({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-[340px] flex-col gap-[18px] rounded-2xl border border-border bg-card p-6 shadow-panel">
      {children}
    </div>
  );
}

function PanelHead({ icon, tint, title, sub, children }: { icon: React.ReactNode; tint: string; title: string; sub: string; children?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-full [&_svg]:size-[18px]", tint)}>{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium text-foreground">{title}</span>
        <span className="block text-[13px] text-muted-foreground">{sub}</span>
      </span>
      {children}
    </div>
  );
}

function BigNumber({ value, of }: { value: string; of: string }) {
  return (
    <p className="font-mono text-[44px] leading-none tracking-[-0.03em] text-foreground tabular-nums">
      {value} <span className="text-lg tracking-normal text-muted-foreground">of {of}</span>
    </p>
  );
}

const SKILL_WEEKS = [5.5, 4, 6.5, 3, 5, 6, 4.5];

function SkillPanel({ t }: { t: number }) {
  const hours = 28 + 14 * t;
  const chip = t > 0.3;
  return (
    <Panel>
      <PanelHead icon={<Code2 />} tint="bg-chart-3/15 text-chart-3" title="Rust" sub="Skill, 100h target">
        <span
          className={cn(
            "rounded-full bg-success-soft px-2.5 py-0.5 font-mono text-[13px] text-success transition-all duration-400",
            chip ? "translate-y-0 opacity-100" : "translate-y-1.5 opacity-0"
          )}
        >
          +1h 30m today
        </span>
      </PanelHead>
      <BigNumber value={hm(hours)} of="100h" />
      <div className="grid grid-cols-[repeat(20,minmax(0,1fr))] gap-[3px]">
        {Array.from({ length: 20 }, (_, i) => (
          <span key={i} className="h-2.5 overflow-hidden rounded-[3px] bg-surface-3">
            <span className="block h-full bg-chart-3" style={{ width: `${Math.max(0, Math.min(1, (hours - i * 5) / 5)) * 100}%` }} />
          </span>
        ))}
      </div>
      <div className="mt-auto flex items-end gap-4">
        <div className="flex-1">
          <p className="mb-2 text-[13px] text-muted-foreground">Hours per week</p>
          <div className="grid h-14 grid-cols-8 items-end gap-[5px]">
            {[...SKILL_WEEKS, 1 + 6.5 * t].map((v, i) => (
              <span
                key={i}
                className={cn("rounded-t-[3px] rounded-b-[1px]", i === 7 ? "bg-chart-3" : "bg-surface-3")}
                style={{ height: `${(v / 8) * 100}%` }}
              />
            ))}
          </div>
        </div>
        <div className="text-right">
          <p className="text-[13px] text-muted-foreground">At this pace</p>
          <p className="mt-0.5 font-mono text-base text-foreground">around Feb 22</p>
        </div>
      </div>
    </Panel>
  );
}

const MILESTONES = [
  { at: 20, name: "Lexer and parser" },
  { at: 40, name: "First program runs" },
  { at: 60, name: "Type checker" },
];

function SandboxPanel({ t }: { t: number }) {
  const hours = 24 + 26 * t;
  const next = MILESTONES.find((m) => hours < m.at);
  const reached40 = hours >= 40;
  return (
    <Panel>
      <PanelHead icon={<Flag />} tint="bg-brand-soft text-brand" title="Build a toy compiler" sub="Sandbox, 120h target" />
      <BigNumber value={hm(hours)} of="120h" />
      <div className="relative mt-1.5">
        <div className="h-2.5 overflow-hidden rounded-full bg-surface-3">
          <div className="h-full rounded-full bg-brand" style={{ width: `${(hours / 120) * 100}%` }} />
        </div>
        {[20, 40, 60, 80, 100].map((a) => (
          <span
            key={a}
            aria-hidden
            className={cn("absolute -top-1 -ml-px h-[18px] w-0.5 rounded-full transition-colors duration-300", hours >= a ? "bg-success" : "bg-border-strong")}
            style={{ left: `${(a / 120) * 100}%` }}
          />
        ))}
      </div>
      <ul className="flex flex-col gap-2.5">
        {MILESTONES.map((m) => {
          const reached = hours >= m.at;
          const isNext = m === next;
          return (
            <li key={m.at} className="flex items-center gap-3">
              <span
                className={cn(
                  "flex size-[18px] shrink-0 items-center justify-center rounded-full transition-colors duration-300",
                  reached ? "bg-success text-background" : isNext ? "border-[1.5px] border-brand" : "border-[1.5px] border-border-strong"
                )}
              >
                {reached && <Check className="size-2.5" strokeWidth={4} />}
              </span>
              <span className="w-9 font-mono text-[13px] text-muted-foreground">{m.at}h</span>
              <span className={cn("flex-1", reached || isNext ? "text-foreground" : "text-muted-foreground")}>{m.name}</span>
              <span className={cn("font-mono text-[13px]", reached ? "text-success" : "text-brand")}>
                {reached ? "reached" : isNext ? `${hm(m.at - hours)} to go` : ""}
              </span>
            </li>
          );
        })}
      </ul>
      <p
        className={cn(
          "mt-auto rounded-xl bg-success-soft px-3.5 py-2.5 text-sm text-success transition-all duration-400",
          reached40 ? "translate-y-0 opacity-100" : "translate-y-1.5 opacity-0"
        )}
      >
        Reached 40h: First program runs
      </p>
    </Panel>
  );
}

const DAYS = [3.5, 4.4, 0.4, 2.5, 3.9, 5.1, 1.7, 3, 0.3, 3.6, 4.6, 2.6, 4.1, 2.1];
const DAY_MAX = 5.5;
const AVERAGE = DAYS.reduce((a, b) => a + b, 0) / DAYS.length;

function OverviewPanel({ t }: { t: number }) {
  const shown = t * DAYS.length;
  const grown = DAYS.filter((_, i) => shown - i >= 1);
  const average = grown.length ? grown.reduce((a, b) => a + b, 0) / grown.length : 0;
  const week = DAYS.slice(7).filter((_, i) => shown - (i + 7) >= 1).reduce((a, b) => a + b, 0);
  return (
    <Panel>
      <PanelHead icon={<BarChart3 />} tint="bg-chart-2/15 text-chart-2" title="Overview" sub="Last 14 days" />
      <div className="grid grid-cols-2 gap-2">
        {[
          ["Daily average", hm(average)],
          ["This week", hm(week)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl bg-surface-2 px-3.5 py-2.5">
            <p className="text-[13px] text-muted-foreground">{label}</p>
            <p className="mt-0.5 font-mono text-xl text-foreground tabular-nums">{value}</p>
          </div>
        ))}
      </div>
      <div className="relative grid min-h-[130px] flex-1 grid-cols-[repeat(14,minmax(0,1fr))] items-end gap-1.5">
        <span
          aria-hidden
          className={cn("absolute inset-x-0 border-t border-dashed border-muted-foreground transition-opacity duration-500", t > 0.6 ? "opacity-100" : "opacity-0")}
          style={{ bottom: `${(AVERAGE / DAY_MAX) * 100}%` }}
        />
        {DAYS.map((v, i) => {
          const k = Math.max(0, Math.min(1, shown - i));
          const today = i === DAYS.length - 1;
          return (
            <span
              key={i}
              className={cn("rounded-t-[4px] rounded-b-[2px]", today ? "border-[1.5px] border-brand bg-brand-soft" : "bg-brand")}
              style={{ height: `${Math.max(2, (v / DAY_MAX) * 100 * k)}%` }}
            />
          );
        })}
      </div>
      <p className="flex justify-between gap-3 text-[13px] text-muted-foreground">
        <span>Dashed line: your two-week average</span>
        <span className="font-mono">today</span>
      </p>
    </Panel>
  );
}
