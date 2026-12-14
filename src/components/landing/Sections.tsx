import { Brand } from "@/components/brand";
import { PrimaryCta } from "./CtaButtons";
import { DayTimeline } from "./DayTimeline";
import { OverTheWeeks } from "./OverTheWeeks";

const column = "mx-auto w-full max-w-6xl px-6";

export function DaySection() {
  return (
    <section id="day" aria-label="A day with clockeden" className={`${column} scroll-mt-20 pt-24 sm:pt-32`}>
      <DayTimeline />
    </section>
  );
}

export function Inside() {
  return (
    <div id="inside" className={`${column} scroll-mt-20 pt-32 sm:pt-40`}>
      <OverTheWeeks />
    </div>
  );
}

const FAQ = [
  {
    q: "Why isn't there a timer?",
    a: "A timer is one more thing to start and forget to stop. Writing the real time when you finish takes a second, and you can still add +15m as you go.",
  },
  {
    q: "What if I don't finish my list?",
    a: "Most days you won't, and that's fine. Close the day and tick what to keep; it moves to tomorrow. Things without a date wait in the backlog.",
  },
  {
    q: "What's the difference between a skill and a sandbox?",
    a: "A skill is something you practise over time toward an hour target. A sandbox is one project with a target and a named milestone every 20 hours.",
  },
  {
    q: "How do I sign in, and what do you store?",
    a: "With your Google account. Your name, email and photo make your profile; everything you track is tied to your account and shown only to you.",
  },
];

export function Faq() {
  return (
    <section
      id="faq"
      className={`${column} grid scroll-mt-20 gap-8 pt-32 sm:pt-40 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:gap-16`}
    >
      <h2 className="font-serif text-[32px] tracking-[-0.02em] text-foreground sm:text-[40px]">Questions</h2>
      <div className="border-b border-border">
        {FAQ.map((f) => (
          <details key={f.q} className="group border-t border-border [&_summary::-webkit-details-marker]:hidden">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-md py-5 text-lg text-foreground outline-none transition-colors hover:text-foreground/80 focus-visible:ring-[3px] focus-visible:ring-ring">
              {f.q}
              <span
                aria-hidden
                className="text-xl leading-none text-muted-foreground transition-transform duration-300 ease-out group-open:rotate-45"
              >
                +
              </span>
            </summary>
            <p className="max-w-[620px] pb-5 text-muted-foreground group-open:animate-in group-open:fade-in-0 group-open:slide-in-from-top-1 group-open:duration-300">
              {f.a}
            </p>
          </details>
        ))}
      </div>
    </section>
  );
}

export function FinalCta({ signedIn }: { signedIn: boolean }) {
  return (
    <section className={`${column} pt-36 pb-28 text-center`}>
      <h2 className="font-serif text-[36px] leading-[1.08] tracking-[-0.02em] text-balance text-foreground sm:text-5xl">
        Tomorrow&apos;s list can start tonight.
      </h2>
      <div className="mt-9 flex justify-center">
        <PrimaryCta signedIn={signedIn} className="h-11 rounded-full px-5 text-[15px]" />
      </div>
    </section>
  );
}

export function LandingFooter() {
  return (
    <footer className="border-t border-border py-8">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-6 text-sm text-muted-foreground sm:flex-row">
        <Brand />
        <p>© {new Date().getFullYear()} clockeden</p>
      </div>
    </footer>
  );
}
