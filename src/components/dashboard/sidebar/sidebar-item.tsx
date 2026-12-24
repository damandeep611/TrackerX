"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { ease } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

interface SidebarItemProps {
  href: string;
  title: string;
  /** A line icon, or a round `IconBadge` for skills and sandboxes. */
  leading: React.ReactNode;
  /** Small text on the right ("42h"). Hidden when collapsed. */
  trailing?: React.ReactNode;
  /** A count (open tasks). Moves onto the icon when collapsed. */
  count?: number;
  isActive: boolean;
  isCollapsed?: boolean;
  /** Distinguishes the shared active-indicator animation per sidebar instance. */
  layoutGroup?: string;
  onNavigate?: () => void;
}

/** Rows of the sidebar that aren't links (search, "All 9 skills") share this look; `data-row` lets `HoverPill` find them. */
export const sidebarRow = cn(
  // The drawer on phones keeps taller rows for fingers.
  "group relative flex h-[34px] w-full items-center gap-2.5 rounded-lg px-2 text-left text-[12.5px] text-foreground/85 outline-none max-md:h-10 max-md:text-[13px]",
  "transition-[color,scale] duration-150 hover:text-foreground active:scale-[0.975] focus-visible:ring-[3px] focus-visible:ring-ring"
);

export default function SidebarItem({
  href,
  title,
  leading,
  trailing,
  count,
  isActive,
  isCollapsed = false,
  layoutGroup = "sidebar",
  onNavigate,
}: SidebarItemProps) {
  const link = (
    <Link
      href={href}
      data-row
      onClick={onNavigate}
      aria-current={isActive ? "page" : undefined}
      aria-label={isCollapsed || count ? (count ? `${title}, ${count} open` : title) : undefined}
      className={cn(
        sidebarRow,
        "[&_svg]:shrink-0",
        isActive && "font-medium text-foreground",
        isCollapsed && "justify-center px-0"
      )}
    >
      {isActive && (
        // The filled row and the mark at the screen's edge slide together to the next link.
        <motion.span
          layoutId={`${layoutGroup}-active`}
          aria-hidden
          className="absolute inset-0 rounded-lg bg-sidebar-accent dark:bg-surface-3"
          transition={{ type: "spring", stiffness: 500, damping: 40 }}
        >
          <span className="absolute inset-y-0 -left-2.5 w-[3px] rounded-r-full bg-brand" />
        </motion.span>
      )}
      <span
        className={cn(
          "relative flex w-5 shrink-0 items-center justify-center transition-colors",
          isActive ? "text-foreground" : "text-muted-foreground group-hover:text-foreground"
        )}
      >
        {leading}
      </span>
      {!isCollapsed && <span className="relative min-w-0 flex-1 animate-in truncate transition-transform duration-200 ease-out fade-in group-hover:translate-x-0.5">{title}</span>}
      {!!count && (
        <span
          className={cn(
            "tabular grid place-items-center overflow-hidden bg-brand/15 font-medium text-brand",
            isCollapsed
              ? "absolute top-0 right-0 bg-[color-mix(in_oklab,var(--brand)_22%,var(--sidebar))] h-4 min-w-4 rounded-full px-1 text-[11px] leading-none"
              : "relative h-5 min-w-5 rounded-md px-1.5 text-[11px]"
          )}
        >
          {/* A new count drops in when a task is added or finished. */}
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={count}
              initial={{ y: -12, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 12, opacity: 0 }}
              transition={{ duration: 0.25, ease: ease.out }}
            >
              {count}
            </motion.span>
          </AnimatePresence>
        </span>
      )}
      {!isCollapsed && trailing !== undefined && trailing !== null && (
        <span className="tabular relative shrink-0 animate-in text-[11px] font-normal text-subtle-foreground transition-colors fade-in group-hover:text-foreground dark:text-muted-foreground dark:group-hover:text-foreground">
          {trailing}
        </span>
      )}
    </Link>
  );

  if (!isCollapsed) return link;

  return (
    <Tooltip>
      <TooltipTrigger asChild>{link}</TooltipTrigger>
      <TooltipContent side="right">{title}</TooltipContent>
    </Tooltip>
  );
}
