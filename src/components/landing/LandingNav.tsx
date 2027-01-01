"use client";

import { useState } from "react";
import Link from "next/link";
import { useMotionValueEvent, useScroll } from "motion/react";
import { Brand } from "@/components/brand";
import { cn } from "@/lib/utils";

const link =
  "rounded-md px-3 py-1.5 text-[15px] outline-none transition-colors hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring";

export function LandingNav({ signedIn }: { signedIn: boolean }) {
  // A hairline appears under the bar once the page has scrolled.
  const { scrollY } = useScroll();
  const [scrolled, setScrolled] = useState(false);
  useMotionValueEvent(scrollY, "change", (y) => setScrolled(y > 8));

  return (
    <header
      className={cn(
        "sticky top-0 z-40 border-b bg-background/80 backdrop-blur-md transition-colors duration-300",
        scrolled ? "border-border" : "border-transparent"
      )}
    >
      <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-6" aria-label="Main">
        <Link href="/" className="rounded-lg outline-none focus-visible:ring-[3px] focus-visible:ring-ring">
          <Brand />
        </Link>
        <div className="flex items-center gap-1">
          <a href="#faq" className={cn(link, "text-muted-foreground max-sm:hidden")}>
            Questions
          </a>
          <Link href={signedIn ? "/dashboard" : "/sign-in"} className={cn(link, "-mr-3 text-foreground")}>
            {signedIn ? "Open dashboard" : "Sign in"}
          </Link>
        </div>
      </nav>
    </header>
  );
}
