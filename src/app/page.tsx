import { getCurrentUser } from "@/lib/require-user";
import { LandingNav } from "@/components/landing/LandingNav";
import { Faq, Features, FinalCta, Hero, HowItWorks, LandingFooter, Numbers } from "@/components/landing/Sections";

export default async function Home() {
  // Signed-in visitors get "Open dashboard" instead of sign-in buttons.
  const signedIn = Boolean(await getCurrentUser());

  return (
    // The landing page is always dark ("Night mono"), whatever the app theme.
    <div className="dark min-h-dvh bg-background text-foreground [color-scheme:dark]">
      <LandingNav signedIn={signedIn} />
      <Hero signedIn={signedIn} />
      <Numbers />
      <HowItWorks />
      <Features />
      <Faq />
      <FinalCta signedIn={signedIn} />
      <LandingFooter />
    </div>
  );
}
