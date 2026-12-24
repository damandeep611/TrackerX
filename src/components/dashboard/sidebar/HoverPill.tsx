"use client";

import { useState, type PointerEvent, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * One soft highlight that glides between the rows under the pointer, instead of
 * each row lighting on its own. Rows opt in with `data-row`; the current page's
 * row has its own fill, so the highlight fades out there.
 */
export function HoverPill({ children, className }: { children: ReactNode; className?: string }) {
  const [spot, setSpot] = useState({ top: 0, height: 0, on: false });
  const hide = () => setSpot((s) => (s.on ? { ...s, on: false } : s));

  const onPointerOver = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "touch") return;
    const row = (e.target as HTMLElement).closest<HTMLElement>("[data-row]");
    if (!row || row.getAttribute("aria-current") === "page") return hide();
    const box = row.getBoundingClientRect();
    const top = box.top - e.currentTarget.getBoundingClientRect().top;
    setSpot((s) => (s.on && s.top === top ? s : { top, height: box.height, on: true }));
  };

  return (
    <div className={cn("relative", className)} onPointerOver={onPointerOver} onPointerLeave={hide} onClick={hide}>
      <span
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-x-0 top-0 rounded-lg bg-sidebar-accent/70 ease-out",
          // Appears in place, then glides.
          spot.on ? "opacity-100 transition-[transform,opacity] duration-200" : "opacity-0 transition-opacity duration-150"
        )}
        style={{ transform: `translateY(${spot.top}px)`, height: spot.height }}
      />
      {children}
    </div>
  );
}
