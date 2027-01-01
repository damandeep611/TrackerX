"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { ease } from "@/lib/motion";
import { cn } from "@/lib/utils";

/** How long a click keeps its section marked while the page scrolls there. */
const SCROLL_MS = 900;
/** A section counts as read once this much (px) of the page's top is left of it. */
const READ_LINE = 120;

/** The list beside the sections. It follows the scroll, and a click goes to the section. */
export function SectionNav({ sections }: { sections: readonly { id: string; title: string }[] }) {
  const [active, setActive] = useState(0);
  const nav = useRef<HTMLElement>(null);
  const held = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const page = nav.current?.closest("main");
    if (!page) return;
    const follow = () => {
      if (held.current) return;
      const line = page.getBoundingClientRect().top + READ_LINE;
      const atEnd = page.scrollTop > 0 && page.scrollTop + page.clientHeight >= page.scrollHeight - 4;
      const at = sections.findIndex((s) => (document.getElementById(s.id)?.getBoundingClientRect().bottom ?? 0) > line);
      setActive(atEnd || at < 0 ? sections.length - 1 : at);
    };
    page.addEventListener("scroll", follow, { passive: true });
    return () => page.removeEventListener("scroll", follow);
  }, [sections]);

  const go = (i: number) => {
    const section = document.getElementById(sections[i].id);
    if (held.current) clearTimeout(held.current);
    held.current = setTimeout(() => (held.current = null), SCROLL_MS);
    setActive(i);
    section?.focus({ preventScroll: true });
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    section?.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "start" });
  };

  return (
    <nav ref={nav} aria-label="Settings sections" className="sticky top-8 grid gap-0.5 @max-3xl:hidden">
      {sections.map((s, i) => (
        <button
          key={s.id}
          type="button"
          aria-current={i === active ? "true" : undefined}
          onClick={() => go(i)}
          className={cn(
            "relative rounded-lg px-3 py-2 text-left text-sm outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring",
            i === active ? "font-medium text-foreground" : "text-muted-foreground hover:text-foreground"
          )}
        >
          {i === active && (
            <motion.span layoutId="settings-section" transition={{ duration: 0.28, ease: ease.out }} className="absolute inset-0 rounded-lg bg-surface-2" aria-hidden />
          )}
          <span className="relative">{s.title}</span>
        </button>
      ))}
    </nav>
  );
}
