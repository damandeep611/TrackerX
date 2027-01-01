import { getCurrentUser } from "@/lib/require-user";
import { landingFontVars } from "@/components/landing/fonts";
import { Hero } from "@/components/landing/Hero";
import { LandingNav } from "@/components/landing/LandingNav";
import { OverTheWeeks } from "@/components/landing/OverTheWeeks";
import { DaySection, Faq, FinalCta, LandingFooter } from "@/components/landing/Sections";

export default async function Home() {
  // Signed-in visitors get "Open dashboard" instead of sign-in buttons.
  const signedIn = Boolean(await getCurrentUser());

  return (
    // The landing page is always dark, whatever the app theme. Serif headings + Instrument Sans body, on warm greys (`.landing`).
    <div
      className={`dark landing ${landingFontVars} min-h-dvh bg-background font-landing text-[17px] leading-[1.55] text-foreground [color-scheme:dark]`}
    >
      <LandingNav signedIn={signedIn} />
      <Hero signedIn={signedIn} />
      <DaySection />
      <OverTheWeeks />
      <Faq />
      <FinalCta signedIn={signedIn} />
      <LandingFooter />
    </div>
  );
}
