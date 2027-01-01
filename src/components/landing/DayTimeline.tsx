"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useInView, useReducedMotion, useScroll } from "motion/react";
import { Check, Pin, Plus } from "lucide-react";
import { DonePanel, DrawnCheck, StrikeLine } from "@/components/dashboard/tracker/DonePanel";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { RollingText } from "@/components/ui/metric";
import { formatDuration } from "@/lib/duration";
import { ease, popIn } from "@/lib/motion";
import { splitTitleTime } from "@/lib/tracker";
import { cn } from "@/lib/utils";
import type { TrackerTask } from "@/types/tracker";

/**
 * "A day with clockeden": four moments of a Monday, each with a small working
 * piece of the Today page. Sample data only; nothing is saved.
 */
export function DayTimeline() {
  const listRef = useRef<HTMLOListElement>(null);
  // The rail fills as the reader moves down the day.
  const { scrollYProgress } = useScroll({ target: listRef, offset: ["start 70%", "end 70%"] });

  return (
    <ol ref={listRef} className="relative">
      <div aria-hidden className="absolute top-2 bottom-0 left-0 w-px bg-border sm:left-[124px]" />
      <motion.div
        aria-hidden
        style={{ scaleY: scrollYProgress }}
        className="absolute top-2 bottom-0 left-0 w-px origin-top bg-brand/70 sm:left-[124px]"
      />
      <Stage
        when="7:40 am"
        title="Write a short list."
        body={
          <>
            Put the time at the end of a task and it becomes the estimate. Whatever you didn&apos;t finish yesterday is
        waiting at the top, with how long it&apos;s been carried.
          </>
        }
        demo={<PlanDemo />}
      />
      <Stage
        when="10:45 am"
        title="Tick it off, say what it took."
        body={
          <>
            No timer running in the corner. When a task is done, tick it: clockeden offers the time left on your
        estimate, or takes the real number. Try it on the row below.
          </>
        }
        demo={<TickDemo />}
      />
      <Stage
        when="2:00 pm"
        title="Big work, in blocks."
        body={
          <>
            Break a long task into 50-minute blocks. Each block you finish gets a check, and the dial shows the day
        filling in. Log the last one.
          </>
        }
        demo={<BlocksDemo />}
      />
      <Stage
        when="6:15 pm"
        title="Close the day."
        last
        body={
          <>
            See what you logged against what you planned. Tick what still matters and it moves to tomorrow. The rest of
        the evening is yours.
          </>
        }
        demo={<CloseDemo />}
      />
    </ol>
  );
}

function Stage({
  when,
  title,
  last = false,
  body,
  demo,
}: {
  when: string;
  title: string;
  last?: boolean;
  body: React.ReactNode;
  demo: React.ReactNode;
}) {
  const ref = useRef<HTMLLIElement>(null);
  // The stage's dot lights up once the reader reaches it.
  const reached = useInView(ref, { once: true, margin: "0px 0px -35% 0px" });

  return (
    <li ref={ref} className={cn("grid sm:grid-cols-[96px_minmax(0,1fr)] sm:gap-x-7", !last && "pb-20 lg:pb-24")}>
      <p
        className={cn(
          "tabular mt-1.5 hidden text-right text-sm transition-colors duration-500 sm:block",
          reached ? "text-foreground" : "text-subtle-foreground"
        )}
      >
        {when}
      </p>
      <div className="relative grid gap-6 pl-8 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)] lg:gap-12">
        <span
          aria-hidden
          className={cn(
            "absolute top-2.5 -left-[5px] size-[11px] rounded-full border-[1.5px] transition-[background-color,border-color,box-shadow] duration-500",
            reached
              ? "border-brand bg-brand shadow-[0_0_0_4px_var(--brand-soft)]"
              : "border-border-strong bg-background"
          )}
        />
        <div>
          <p className="tabular mb-2 text-sm text-muted-foreground sm:hidden">{when}</p>
          <h2 className="font-serif text-[28px] leading-[1.12] tracking-[-0.015em] text-foreground sm:text-[32px]">
            {title}
          </h2>
          <p className="mt-3 max-w-[460px] text-muted-foreground">{body}</p>
        </div>
        <div className="lg:pt-1">{demo}</div>
      </div>
    </li>
  );
}

const card = "overflow-hidden rounded-2xl border border-border bg-card shadow-panel";
const row = "flex items-center gap-3 border-b border-border px-[18px] py-3 last:border-b-0";

/* 7:40 am — the add row reads the time in the title. */

const EXAMPLE = "Fix auth bug 1h30";
const MAX_ADDED = 3;

function PlanDemo() {
  const cardRef = useRef<HTMLDivElement>(null);
  const inView = useInView(cardRef, { once: true, amount: 0.6 });
  const reduce = useReducedMotion();
  const [text, setText] = useState("");
  const [focused, setFocused] = useState(false);
  const [added, setAdded] = useState<{ id: number; title: string; minutes: number | null }[]>([]);
  const touched = useRef(false);
  const nextId = useRef(1);

  // Types the example once the card is in view, unless the reader got there first.
  useEffect(() => {
    if (!inView || touched.current) return;
    let i = 0;
    const id = window.setInterval(() => {
      if (touched.current) return window.clearInterval(id);
      // Reduced motion: the whole example at once.
      i = reduce ? EXAMPLE.length : i + 1;
      setText(EXAMPLE.slice(0, i));
      if (i >= EXAMPLE.length) window.clearInterval(id);
    }, 70);
    return () => window.clearInterval(id);
  }, [inView, reduce]);

  const parsed = splitTitleTime(text);

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const title = (parsed?.title ?? text).trim();
    if (!title) return;
    touched.current = true;
    setAdded((rows) => [...rows, { id: nextId.current++, title, minutes: parsed?.minutes ?? null }].slice(-MAX_ADDED));
    setText("");
  };

  return (
    <div ref={cardRef} className={card}>
      <p className="flex items-center gap-2.5 border-b border-border px-[18px] py-3.5 text-sm text-muted-foreground">
        <Pin className="size-3.5 text-chart-2" aria-hidden />
        Deep work before lunch. Slack after 12.
      </p>
      <ul>
        <li className={row}>
          <OpenCircle />
          <span className="min-w-0 flex-1">Refactor settings page</span>
          <span className="rounded-full bg-warning-soft px-2 py-0.5 text-xs text-warning">3d ago</span>
          <span className="tabular text-sm text-muted-foreground">1h</span>
        </li>
        <li className={row}>
          <OpenCircle />
          <span className="min-w-0 flex-1">Review open pull requests</span>
          <span className="tabular text-sm text-muted-foreground">45m</span>
        </li>
        <AnimatePresence initial={false}>
          {added.map((t) => (
            <motion.li
              key={t.id}
              layout
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.28, ease: ease.out }}
              className="overflow-hidden border-b border-border"
            >
              <motion.div
                initial={{ backgroundColor: "var(--brand-soft)" }}
                animate={{ backgroundColor: "rgba(0,0,0,0)" }}
                transition={{ duration: 1.2, ease: ease.out }}
                className="flex items-center gap-3 px-[18px] py-3"
              >
                <OpenCircle />
                <span className="min-w-0 flex-1 break-words">{t.title}</span>
                <span className="tabular text-sm text-muted-foreground">
                  {t.minutes ? formatDuration(t.minutes) : "no estimate"}
                </span>
              </motion.div>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      <form onSubmit={add} className="flex items-center gap-3 px-[18px] py-3">
        <motion.span
          aria-hidden
          animate={{ rotate: focused ? 90 : 0 }}
          transition={{ duration: 0.25, ease: ease.out }}
          className="flex text-muted-foreground"
        >
          <Plus className="size-4" />
        </motion.span>
        <label htmlFor="landing-add" className="sr-only">
          Add a task
        </label>
        <input
          id="landing-add"
          value={text}
          onChange={(e) => {
            touched.current = true;
            setText(e.target.value);
          }}
          onFocus={() => {
            touched.current = true;
            setFocused(true);
          }}
          onBlur={() => setFocused(false)}
          placeholder="Add a task, e.g. Read chapter 8 45m"
          autoComplete="off"
          maxLength={120}
          className="min-w-0 flex-1 bg-transparent text-foreground outline-none placeholder:text-subtle-foreground"
        />
        {/* Turns into the brand estimate chip the moment the title holds a time. */}
        <motion.span
          key={parsed ? "on" : "off"}
          initial={parsed ? { scale: 0.85, opacity: 0.4 } : false}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.22, ease: ease.out }}
          className={cn(
            "tabular shrink-0 rounded-full px-2.5 py-1 text-[13px] transition-colors",
            parsed ? "bg-brand-soft text-brand" : "text-subtle-foreground"
          )}
        >
          est{parsed && <> <RollingText value={formatDuration(parsed.minutes)} /></>}
        </motion.span>
      </form>
      <AnimatePresence initial={false}>
        {text.trim() && (
          <motion.p
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: ease.out }}
            className="overflow-hidden border-t border-border bg-surface-2 px-[18px] text-[13px] text-muted-foreground"
          >
            <span className="block py-2">Press Enter to add it to the list.</span>
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}

function OpenCircle() {
  return <span aria-hidden className="size-4 shrink-0 rounded-full border-[1.5px] border-border-strong" />;
}

/* 10:45 am — tick a task: the real done panel, then the settle. */

const DEMO_TASK: TrackerTask = {
  id: "landing-demo",
  title: "Fix auth bug on sign-in",
  estimateMinutes: 90,
  actualMinutes: 75,
  done: false,
  carry: false,
  carriedFrom: null,
  blockSize: null,
  blockTaps: [],
  earlierBlocks: [],
  skillId: null,
  skillTag: null,
  logs: [],
};

function TickDemo() {
  const [phase, setPhase] = useState<"open" | "panel" | "done">("open");
  const [logged, setLogged] = useState(DEMO_TASK.actualMinutes ?? 0);
  const done = phase === "done";

  return (
    <div>
      <div className={card}>
        <div className="relative">
          <motion.div
            animate={{ backgroundColor: done ? "var(--success-soft)" : "rgba(0,0,0,0)" }}
            transition={{ duration: 0.4, ease: ease.out }}
            className="flex items-center gap-3 px-[18px] py-3.5"
          >
            <button
              type="button"
              data-done-trigger={DEMO_TASK.id}
              aria-label={done ? "Done" : `Mark ${DEMO_TASK.title} as done`}
              aria-pressed={done}
              onClick={() => !done && setPhase((p) => (p === "panel" ? "open" : "panel"))}
              className={cn(
                "group/tick flex size-[22px] shrink-0 items-center justify-center rounded-full outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring",
                done
                  ? "bg-success text-primary-foreground"
                  : phase === "panel"
                    ? "border-[1.5px] border-brand"
                    : "border-[1.5px] border-border-strong hover:border-muted-foreground"
              )}
            >
              {done ? (
                <DrawnCheck className="size-3" />
              ) : (
                <Check
                  className="size-3 text-muted-foreground opacity-0 transition-opacity group-hover/tick:opacity-60"
                  strokeWidth={3}
                  aria-hidden
                />
              )}
            </button>
            <span
              className={cn(
                "relative min-w-0 flex-1 transition-colors duration-300",
                done ? "text-muted-foreground" : "text-foreground"
              )}
            >
              {DEMO_TASK.title}
              {done && <StrikeLine />}
            </span>
            <span className="tabular shrink-0 text-sm text-muted-foreground">
              1h 30m /{" "}
              <RollingText value={formatDuration(logged)} className={done ? "text-success" : undefined} />
            </span>
          </motion.div>
          <AnimatePresence>
            {phase === "panel" && (
              <DonePanel
                task={{ ...DEMO_TASK, actualMinutes: logged }}
                className="top-1.5 right-1.5 bottom-1.5"
                onCancel={() => setPhase("open")}
                onComplete={(m) => {
                  setLogged((l) => l + m);
                  setPhase("done");
                }}
              />
            )}
          </AnimatePresence>
        </div>
        <AnimatePresence initial={false}>
          {done && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.25, ease: ease.out }}
              className="overflow-hidden border-t border-border"
            >
              <div className="flex items-center justify-between px-[18px] py-2.5 text-sm text-muted-foreground">
                <span>Logged on the day at 10:45 am</span>
                <Button
                  type="button"
                  size="xs"
                  variant="ghost"
                  onClick={() => {
                    setLogged(DEMO_TASK.actualMinutes ?? 0);
                    setPhase("open");
                  }}
                >
                  Undo
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <p className="mt-2.5 text-[13px] text-subtle-foreground">
        {done ? "That’s the whole habit." : "Tick the circle to finish the task."}
      </p>
    </div>
  );
}

/* 2:00 pm — blocks and the dial. */

/** Minutes from 12 o'clock on a 12h dial → a fraction of the ring. */
const RING = 720;
const arc = (start: number, length: number) => ({
  pathOffset: (start + 3) / RING,
  pathLength: Math.max(0, length - 6) / RING,
});

function BlocksDemo() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.5 });
  const [lastDone, setLastDone] = useState(false);
  const logged = lastDone ? 120 : 90;
  // Hand: 2:00 pm, or 2:30 once the last block is logged.
  const handAt = lastDone ? 150 : 120;
  // The svg is turned -90°, so 0 points to 12 o'clock.
  const angle = (handAt / RING) * 2 * Math.PI;
  const hand = { x2: 50 + 33 * Math.cos(angle), y2: 50 + 33 * Math.sin(angle) };
  const hidden = { pathOffset: 0, pathLength: 0 };
  const draw = (start: number, length: number, delay: number) => ({
    initial: hidden,
    animate: inView ? arc(start, length) : hidden,
    transition: { duration: 0.7, delay, ease: ease.out },
  });

  return (
    <div ref={ref} className={cn(card, "flex flex-wrap items-center gap-6 p-[18px]")}>
      <svg viewBox="0 0 100 100" className="size-[132px] shrink-0 -rotate-90" aria-hidden>
        <circle cx="50" cy="50" r="42" fill="none" strokeWidth="7" className="stroke-surface-2" />
        {/* Earlier work, the morning */}
        <motion.circle cx="50" cy="50" r="42" fill="none" strokeWidth="7" className="stroke-success" {...draw(495, 195, 0)} />
        {/* Planned for later */}
        <motion.circle cx="50" cy="50" r="42" fill="none" strokeWidth="7" className="stroke-subtle-foreground/60" {...draw(180, 150, 0.15)} />
        {/* Two blocks logged */}
        <motion.circle cx="50" cy="50" r="42" fill="none" strokeWidth="7" className="stroke-success" {...draw(30, 90, 0.3)} />
        {/* The last block: in progress, then logged */}
        <motion.circle
          cx="50"
          cy="50"
          r="42"
          fill="none"
          strokeWidth="7"
          initial={hidden}
          animate={inView ? arc(120, 30) : hidden}
          transition={{ duration: 0.7, delay: 0.45, ease: ease.out }}
          className={cn("transition-[stroke] duration-300", lastDone ? "stroke-success" : "stroke-brand")}
        />
        <motion.line
          x1="50"
          y1="50"
          initial={false}
          animate={hand}
          transition={{ duration: 0.5, ease: ease.out }}
          strokeWidth="1.5"
          strokeLinecap="round"
          className="stroke-foreground"
        />
        <circle cx="50" cy="50" r="2.5" className="fill-foreground" />
      </svg>
      <div className="min-w-0 flex-1 basis-60">
        <p className={cn("relative inline-block transition-colors", lastDone ? "text-muted-foreground" : "text-foreground")}>
          Write the blocks post draft
          {lastDone && <StrikeLine />}
        </p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <DoneChip label="50m" />
          <DoneChip label="40m" />
          <motion.button
            type="button"
            layout
            onClick={() => setLastDone((d) => !d)}
            aria-label={lastDone ? "Undo the last block" : "Log the last 30-minute block"}
            whileTap={{ scale: 0.95 }}
            className={cn(
              "tabular inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[13px] outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring",
              lastDone
                ? "bg-success-soft text-success"
                : "border border-brand text-brand hover:bg-brand-soft"
            )}
          >
            {lastDone && <DrawnCheck className="size-3" />}
            30m
          </motion.button>
        </div>
        <p className="tabular mt-3 text-sm text-muted-foreground">
          <RollingText value={formatDuration(logged)} className={lastDone ? "text-success" : "text-foreground"} /> of 2h
          logged
        </p>
      </div>
    </div>
  );
}

function DoneChip({ label }: { label: string }) {
  return (
    <span className="tabular inline-flex h-7 items-center gap-1 rounded-full bg-success-soft px-2.5 text-[13px] text-success">
      <Check className="size-3" strokeWidth={3} aria-hidden />
      {label}
    </span>
  );
}

/* 6:15 pm — close the day. */

function CloseDemo() {
  const [closed, setClosed] = useState(false);
  const [carry, setCarry] = useState(true);

  return (
    <div className={card}>
      <AnimatePresence mode="wait" initial={false}>
        {closed ? (
          <motion.div
            key="closed"
            variants={popIn}
            initial="hidden"
            animate="show"
            exit="exit"
            className="flex flex-wrap items-center gap-3.5 p-[18px]"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full border-2 border-success text-success">
              <DrawnCheck className="size-4" />
            </span>
            <span className="min-w-[200px] flex-1">
              <span className="block text-foreground">Day closed at 6:15 pm</span>
              <span className="tabular block text-sm text-muted-foreground">
                6h 05m logged. {carry ? "1 task on Tuesday's list." : "Nothing moved to tomorrow."}
              </span>
            </span>
            <Button type="button" variant="outline" size="sm" onClick={() => setClosed(false)}>
              Reopen day
            </Button>
          </motion.div>
        ) : (
          <motion.div key="open" variants={popIn} initial="hidden" animate="show" exit="exit" className="p-[18px]">
            <dl className="grid grid-cols-3 gap-2">
              <Tile label="Logged" value="6h 05m" tone="text-success" />
              <Tile label="Planned" value="7h 35m" />
              <Tile label="Done" value="6 of 7" />
            </dl>
            <p className="mt-4 mb-1 text-sm text-muted-foreground">Move to tomorrow</p>
            <label className="flex cursor-pointer items-center gap-3 py-2">
              <Checkbox checked={carry} onCheckedChange={(v) => setCarry(v === true)} />
              <span className={cn("flex-1 transition-colors", carry ? "text-foreground" : "text-muted-foreground")}>
                Refactor settings page
              </span>
              <AnimatePresence initial={false}>
                {carry && (
                  <motion.span
                    initial={{ opacity: 0, x: -6 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -6 }}
                    transition={{ duration: 0.2, ease: ease.out }}
                    className="text-[13px] text-muted-foreground"
                  >
                    to Tuesday
                  </motion.span>
                )}
              </AnimatePresence>
              <span className="tabular text-sm text-muted-foreground">1h</span>
            </label>
            <Button type="button" onClick={() => setClosed(true)} className="mt-3 h-11 w-full rounded-xl text-[15px]">
              Close the day
            </Button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Tile({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-xl bg-surface-2 px-3 py-2.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={cn("tabular text-[15px] text-foreground", tone)}>{value}</dd>
    </div>
  );
}
