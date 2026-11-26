import { Check, Minus, Plus } from "lucide-react";
import { Brand } from "@/components/brand";
import { PrimaryCta } from "./CtaButtons";
import { ConsistencyPreview, SandboxPreview } from "./Previews";

const container = "mx-auto w-full max-w-6xl px-4 sm:px-6";

function Eyebrow({ children }: { children: React.ReactNode }) {
  return <p className="font-mono text-[13px] text-success">{children}</p>;
}

export function Hero({ signedIn }: { signedIn: boolean }) {
  return (
    <section className={`${container} grid items-center gap-14 pt-16 pb-20 sm:pt-24 lg:grid-cols-[1.2fr_1fr]`}>
      <div className="animate-in fade-in-0 slide-in-from-bottom-2 duration-700">
        <Eyebrow>{"// plan · do · close the day"}</Eyebrow>
        <h1 className="mt-5 text-5xl leading-[0.98] font-semibold tracking-[-0.045em] text-balance text-foreground sm:text-7xl">
          Hours in.
          <br />
          <span className="text-subtle-foreground">Noise out.</span>
        </h1>
        <p className="mt-6 max-w-md text-lg text-pretty text-muted-foreground">
          A quiet tracker for deliberate practice. Plan the day, note what each thing took, and watch your
          skills fill up hour by hour.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
          <PrimaryCta signedIn={signedIn} />
          <a
            href="#how"
            className="inline-flex h-10 items-center justify-center rounded-full border border-border-strong px-5 text-sm text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring"
          >
            How it works
          </a>
        </div>
      </div>
      <div className="mx-auto w-full max-w-sm space-y-3 animate-in fade-in-0 slide-in-from-bottom-4 duration-1000">
        <SessionCard />
        <div className="flex items-center gap-3 rounded-full border border-border bg-card px-4 py-3">
          <span className="min-w-0 flex-1">
            <span className="block text-sm text-foreground">Day closed</span>
            <span className="tabular block text-xs text-muted-foreground">4h 10m · 4/5 done · 1 carried</span>
          </span>
          <span className="flex size-8 items-center justify-center rounded-full border-2 border-success text-success">
            <Check className="size-4" strokeWidth={3} aria-hidden />
          </span>
        </div>
      </div>
    </section>
  );
}

/** A still of the session control from the app (decorative). */
function SessionCard() {
  return (
    <div
      aria-label="Example: logging 1h 30m on Rust"
      role="img"
      className="rounded-[28px] border border-border bg-background p-6 shadow-[0_40px_80px_-30px_rgb(0_0_0/0.8)]"
    >
      <p className="text-center text-[13px] text-muted-foreground">Rust · this session</p>
      <div className="mt-3 flex items-center justify-between">
        <span className="flex size-11 items-center justify-center rounded-full bg-surface-3 text-muted-foreground">
          <Minus className="size-5" />
        </span>
        <span className="tabular text-5xl font-medium tracking-tight text-foreground">1h 30m</span>
        <span className="flex size-11 items-center justify-center rounded-full bg-surface-3 text-muted-foreground">
          <Plus className="size-5" />
        </span>
      </div>
      <div className="relative mt-4 flex h-6 items-center justify-between">
        {Array.from({ length: 13 }, (_, i) => (
          <span key={i} className={i % 4 === 0 ? "h-4 w-px bg-border-strong" : "h-2.5 w-px bg-border-strong"} />
        ))}
        <span className="absolute top-0 left-1/2 h-6 w-0.5 -translate-x-1/2 rounded-full bg-success" />
      </div>
      <div className="mt-4 grid grid-cols-4 gap-1.5">
        {["25m", "50m", "1h 30m", "2h"].map((m) => (
          <span
            key={m}
            className={
              m === "1h 30m"
                ? "tabular flex h-9 items-center justify-center rounded-full bg-foreground text-sm text-background"
                : "tabular flex h-9 items-center justify-center rounded-full bg-surface-3 text-sm text-muted-foreground"
            }
          >
            {m}
          </span>
        ))}
      </div>
      <dl className="mt-4 space-y-2 rounded-2xl bg-card px-4 py-3 text-sm">
        <div className="flex justify-between">
          <dt className="text-muted-foreground">Rust total</dt>
          <dd className="tabular text-success">+1h 30m → 19h 30m</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-muted-foreground">Target</dt>
          <dd className="tabular text-foreground">60h</dd>
        </div>
      </dl>
      <p className="mt-3 flex h-12 items-center justify-center rounded-2xl bg-surface-3 text-[15px] text-foreground">
        Log 1h 30m
      </p>
    </div>
  );
}

const NUMBERS = [
  { value: "0", label: "timers to start, or forget to stop" },
  { value: "1", label: "place to plan the day and write down your time" },
  { value: "20h", label: "between milestones on every sandbox dial" },
];

export function Numbers() {
  return (
    <section className={container}>
      <dl className="grid border-y border-border sm:grid-cols-3">
        {NUMBERS.map((n, i) => (
          <div key={n.value} className={i < 2 ? "border-b border-border px-6 py-10 sm:border-r sm:border-b-0" : "px-6 py-10"}>
            <dt className="sr-only">{n.label}</dt>
            <dd className="tabular text-5xl font-medium tracking-tight text-foreground">{n.value}</dd>
            <dd className="mt-2 text-muted-foreground">{n.label}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

const STEPS = [
  {
    when: "morning",
    title: "Plan",
    body: "A short list for today with a rough estimate each. Yesterday's leftovers are already waiting.",
  },
  {
    when: "during",
    title: "Note the time",
    body: "Tick a task off and type how long it really took: “1h 30m”. Nothing to start, nothing to stop.",
  },
  {
    when: "evening",
    title: "Close the day",
    body: "Carry over what's left, write one thing you learned, and sketch tomorrow.",
  },
];

export function HowItWorks() {
  return (
    <section id="how" className={`${container} scroll-mt-20 pt-28`}>
      <h2 className="max-w-xl text-4xl font-semibold tracking-[-0.04em] text-foreground sm:text-5xl">
        One small loop, every day.
      </h2>
      <ol className="mt-10 grid gap-3 md:grid-cols-3">
        {STEPS.map((s) => (
          <li key={s.title} className="rounded-2xl border border-border bg-card p-6">
            <p className="font-mono text-[13px] text-subtle-foreground">{s.when}</p>
            <h3 className="mt-4 text-lg font-medium tracking-tight text-foreground">{s.title}</h3>
            <p className="mt-2 text-muted-foreground">{s.body}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

const FEATURES = [
  { title: "Today", body: "A short plan with estimates. Tick it off, type the real time, close the day." },
  { title: "Skills", body: "An hour target per skill, your real pace, and the date you'll get there." },
  { title: "Sandboxes", body: "Deep-work projects with a dial, named milestones and the links you keep using." },
];

export function Features() {
  return (
    <section id="features" className={`${container} scroll-mt-20 pt-28`}>
      <h2 className="max-w-xl text-4xl font-semibold tracking-[-0.04em] text-foreground sm:text-5xl">
        Built for the long game.
      </h2>
      <ul className="mt-10 grid gap-3 md:grid-cols-3">
        {FEATURES.map((f) => (
          <li key={f.title} className="rounded-2xl border border-border bg-card p-6">
            <h3 className="text-lg font-medium tracking-tight text-foreground">{f.title}</h3>
            <p className="mt-2 text-muted-foreground">{f.body}</p>
          </li>
        ))}
      </ul>
      {/* The real components, on sample data. */}
      <div className="mt-3 grid items-start gap-3 lg:grid-cols-2">
        <SandboxPreview />
        <ConsistencyPreview />
      </div>
    </section>
  );
}

const FAQ = [
  {
    q: "Why isn't there a timer?",
    a: "Timers add a job: remembering to start and stop them. Writing the time down when you're done takes a second, and the caps per entry keep the numbers honest.",
  },
  {
    q: "What's the difference between a skill and a sandbox?",
    a: "A skill is something you practise over time toward an hour target. A sandbox is a single deep-work project with an hour target and a milestone every 20 hours.",
  },
  {
    q: "How is the finish date estimated?",
    a: "From your average hours per week over the last four weeks. If you haven't logged anything in that window, it says so instead of guessing.",
  },
  {
    q: "Can I fix a mistake?",
    a: "Every log shows an Undo right away, and anything can be edited or deleted later.",
  },
  {
    q: "How do I sign in, and what do you store?",
    a: "With your Google account. Your name, email and profile photo are used for your profile; everything you track is tied to your account and only shown to you.",
  },
];

export function Faq() {
  return (
    <section id="faq" className={`${container} grid scroll-mt-20 gap-10 pt-28 lg:grid-cols-[1fr_1.6fr]`}>
      <h2 className="text-4xl font-semibold tracking-[-0.04em] text-foreground">Questions, answered.</h2>
      <div className="divide-y divide-border rounded-2xl border border-border bg-card">
        {FAQ.map((f) => (
          <details key={f.q} className="group px-5 [&_summary::-webkit-details-marker]:hidden">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-sm font-medium text-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring">
              {f.q}
              <span
                aria-hidden
                className="text-lg leading-none text-muted-foreground transition-transform duration-200 group-open:rotate-45"
              >
                +
              </span>
            </summary>
            <p className="pb-4 text-sm text-muted-foreground">{f.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

export function FinalCta({ signedIn }: { signedIn: boolean }) {
  return (
    <section className={`${container} pt-36 pb-24 text-center`}>
      <h2 className="mx-auto max-w-2xl text-5xl leading-[1.02] font-semibold tracking-[-0.05em] text-foreground sm:text-6xl">
        Put in the hours.
        <br />
        <span className="text-subtle-foreground">We&apos;ll keep count.</span>
      </h2>
      <div className="mt-9 flex justify-center">
        <PrimaryCta signedIn={signedIn} />
      </div>
    </section>
  );
}

export function LandingFooter() {
  return (
    <footer className="border-t border-border py-8">
      <div className={`${container} flex flex-col items-center justify-between gap-3 text-sm text-muted-foreground sm:flex-row`}>
        <Brand />
        <p>© {new Date().getFullYear()} clockeden</p>
      </div>
    </footer>
  );
}
