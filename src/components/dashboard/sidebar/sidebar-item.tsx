"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

interface SidebarItemProps {
  href: string;
  title: string;
  /** An icon element, or a colored dot for skills. */
  leading: React.ReactNode;
  /** Small text on the right ("3 left", "42h"). Hidden when collapsed. */
  trailing?: React.ReactNode;
  isActive: boolean;
  isCollapsed?: boolean;
  /** Distinguishes the shared active-indicator animation per sidebar instance. */
  layoutGroup?: string;
  onNavigate?: () => void;
}

export default function SidebarItem({
  href,
  title,
  leading,
  trailing,
  isActive,
  isCollapsed = false,
  layoutGroup = "sidebar",
  onNavigate,
}: SidebarItemProps) {
  const link = (
    <Link
      href={href}
      onClick={onNavigate}
      aria-current={isActive ? "page" : undefined}
      className={cn(
        "group relative flex h-8 items-center gap-2.5 rounded-lg px-2.5 text-[13px] outline-none transition-colors duration-150",
        "focus-visible:ring-[3px] focus-visible:ring-ring",
        "[&_svg]:size-4 [&_svg]:shrink-0",
        isActive
          ? "font-medium text-sidebar-accent-foreground"
          : "text-sidebar-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
        isCollapsed && "justify-center px-0"
      )}
    >
      {isActive && (
        <motion.span
          layoutId={`${layoutGroup}-active`}
          aria-hidden
          className="absolute inset-0 rounded-lg bg-sidebar-accent"
          transition={{ type: "spring", stiffness: 500, damping: 40 }}
        />
      )}
      <span className="relative flex shrink-0 items-center justify-center">{leading}</span>
      {!isCollapsed && (
        <>
          <span className="relative min-w-0 flex-1 truncate">{title}</span>
          {trailing !== undefined && trailing !== null && (
            <span className="tabular relative shrink-0 text-xs text-subtle-foreground">{trailing}</span>
          )}
        </>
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
