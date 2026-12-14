"use client";

import { useState } from "react";
import Link from "next/link";
import { useMotionValueEvent, useScroll } from "motion/react";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const links = [
  { href: "#day", label: "A day" },
  { href: "#inside", label: "What's inside" },
  { href: "#faq", label: "Questions" },
];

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
          <ul className="mr-2 hidden items-center gap-1 md:flex">
            {links.map((l) => (
              <li key={l.href}>
                <a
                  href={l.href}
                  className="rounded-md px-3 py-1.5 text-[15px] text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring"
                >
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
          <Button asChild size="sm" variant={signedIn ? "default" : "outline"} className="rounded-full px-4">
            <Link href={signedIn ? "/dashboard" : "/sign-in"}>{signedIn ? "Open dashboard" : "Sign in"}</Link>
          </Button>
        </div>
      </nav>
    </header>
  );
}
