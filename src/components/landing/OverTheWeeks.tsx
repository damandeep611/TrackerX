"use client";

import type { CSSProperties, ReactNode } from "react";
import { useDrawIn } from "@/hooks/useDrawIn";
import { cn } from "@/lib/utils";

/** Each figure starts drawing this long (seconds) after the one before it. */
const STAGGER = 0.35;

type Delay = (seconds: number) => CSSProperties | undefined;

const PARTS: { title: string; body: string; figure: (delay: Delay, start: number) => ReactNode }[] = [
  {
    title: "Skills",
    body: "Give it an hour target, like 100 hours of Rust. Log your sessions, and your pace over the last four weeks gives you a date you can trust.",
    figure: (delay, start) => <Target delay={delay} start={start} />,
  },
  {
    title: "Sandboxes",
    body: "One project, one target, and a milestone you name every 20 hours, so a long build has places to arrive.",
    figure: (delay, start) => <Stretches delay={delay} start={start} />,
  },
  {
    title: "Overview",
    body: "Hours per day against your two-week average, and thirteen weeks at a glance. A light day looks light.",
    figure: (delay, start) => <Days delay={delay} start={start} />,
  },
];

/** What the days add up to: three short columns, each under a small drawing of its page. */
export function OverTheWeeks() {
  const [ref, play, delay] = useDrawIn<HTMLDivElement>(2.4);
  return (
    <section id="weeks" className="mx-auto w-full max-w-6xl scroll-mt-20 px-6 pt-28 sm:pt-32">
      <h2 className="max-w-[16ch] font-serif text-[32px] leading-[1.12] tracking-[-0.022em] text-foreground sm:text-[44px]">
        Over the weeks, it adds up.
      </h2>
      <div ref={ref} style={play} className="mt-11 grid gap-10 md:grid-cols-3">
        {PARTS.map((p, i) => (
          <div key={p.title} className="border-t border-border-strong pt-5">
            <div aria-hidden className="grid h-16 content-center">
              {p.figure(delay, i * STAGGER)}
            </div>
            <h3 className="mt-2.5 font-serif text-[25px] tracking-[-0.02em] text-foreground">{p.title}</h3>
            <p className="mt-2 text-base text-muted-foreground">{p.body}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

type FigureProps = { delay: Delay; start: number };

/** 62 of 100 hours, a tick for every two. */
function Target({ delay, start }: FigureProps) {
  return (
    <div className="flex h-7 items-end justify-between">
      {Array.from({ length: 51 }, (_, i) => (
        <span
          key={i}
          className={cn("bar-in w-0.5 rounded-full", i % 10 === 0 ? "h-full" : "h-3/5", i <= 31 ? "bg-brand" : "bg-border-strong")}
          style={delay(start + i * 0.015)}
        />
      ))}
    </div>
  );
}

/** Five stretches of a project, three and a half of them worked. */
function Stretches({ delay, start }: FigureProps) {
  return (
    <div className="flex gap-1">
      {[1, 1, 1, 0.5, 0].map((share, i) => (
        <span key={i} className="h-[22px] flex-1 overflow-hidden rounded-md bg-surface-3">
          {share > 0 && <span className="sweep-in block h-full bg-brand" style={{ width: `${share * 100}%`, ...delay(start + i * 0.18) }} />}
        </span>
      ))}
    </div>
  );
}

const HOURS = [3.5, 4.4, 0.4, 2.5, 3.9, 5.1, 1.7, 3, 0.3, 3.6, 4.6, 2.6, 4.1, 2.1];
const MOST = Math.max(...HOURS);

function Days({ delay, start }: FigureProps) {
  return (
    <div className="flex h-12 items-end gap-1">
      {HOURS.map((h, i) => (
        <span key={i} className="bar-in flex-1 rounded-t-[3px] bg-brand" style={{ height: `${(h / MOST) * 100}%`, ...delay(start + i * 0.04) }} />
      ))}
    </div>
  );
}
