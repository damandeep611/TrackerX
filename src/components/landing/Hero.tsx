import { PrimaryCta } from "./CtaButtons";

const LINES = ["Plan the day.", "Keep the hours.", "Close it with a clear head."];

/** Each step of the entrance starts this much after the previous one (`.landing-rise`). */
const STEP_MS = 120;
const at = (i: number) => ({ animationDelay: `${80 + i * STEP_MS}ms` });

/**
 * The page's one orchestrated moment: the three sentences arrive in turn, then
 * the rest. Plain CSS, so it plays before hydration and is skipped with reduced motion.
 */
export function Hero({ signedIn }: { signedIn: boolean }) {
  return (
    <section className="mx-auto grid w-full max-w-6xl items-end gap-8 px-6 pt-14 sm:pt-20 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-16">
      <h1 className="max-w-[640px] font-serif text-[38px] leading-[1.06] tracking-[-0.02em] text-foreground sm:text-5xl lg:text-[54px]">
        {LINES.map((line, i) => (
          <span key={line} className="landing-rise inline-block" style={at(i)}>
            {line}
            {i < LINES.length - 1 && " "}
          </span>
        ))}
      </h1>
      <div className="landing-rise lg:pb-1.5" style={at(LINES.length)}>
        <p className="max-w-[460px] text-pretty text-muted-foreground">
          clockeden is a calm daily planner that writes down where your time actually went, and adds it up toward the
          things you&apos;re getting good at.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <PrimaryCta signedIn={signedIn} className="h-11 rounded-full px-5 text-[15px]" />
          <a
            href="#day"
            className="inline-flex h-11 items-center rounded-full border border-border-strong px-5 text-[15px] text-foreground outline-none transition-colors hover:bg-surface-2 focus-visible:ring-[3px] focus-visible:ring-ring"
          >
            Walk through a day
          </a>
        </div>
      </div>
    </section>
  );
}
