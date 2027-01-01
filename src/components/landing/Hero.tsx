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
    <section className="mx-auto w-full max-w-6xl px-6 pt-14 sm:pt-[70px]">
      <h1 className="max-w-[15ch] font-serif text-[40px] leading-[1.05] tracking-[-0.022em] text-foreground sm:text-[54px] lg:text-[66px]">
        {LINES.map((line, i) => (
          // Inline, so the sentences wrap as one text; each fades in on its own.
          <span key={line} className="landing-fade" style={at(i)}>
            {line}
            {i < LINES.length - 1 && " "}
          </span>
        ))}
      </h1>
      <div className="landing-rise mt-8 flex flex-wrap items-center gap-x-7 gap-y-5" style={at(LINES.length)}>
        <PrimaryCta signedIn={signedIn} />
        <p className="max-w-[48ch] basis-80 text-pretty text-muted-foreground sm:flex-1">
          A calm daily planner that writes down where your time actually went. Scroll through one Monday.
        </p>
      </div>
    </section>
  );
}
