import { createElement, type CSSProperties } from "react";
import { cn } from "@/lib/utils";
import { resolveItemIcon } from "@/lib/item-icons";

const SIZES = {
  sm: "size-7 [&_svg]:size-3.5",
  md: "size-9 [&_svg]:size-[18px]",
  lg: "size-12 [&_svg]:size-[22px]",
} as const;

/**
 * Round badge: the face of a skill or sandbox. `color` is the item's stored
 * accent (data, not a theme token); without one it uses the app color. Solid
 * or a light tint, as picked in Settings (`tone-fill`).
 */
export function IconBadge({
  icon,
  hints = [],
  color,
  size = "md",
  muted = false,
  className,
}: {
  icon: string | null | undefined;
  /** Name/category, used to guess an icon when none was picked. */
  hints?: (string | null | undefined)[];
  color?: string;
  size?: keyof typeof SIZES;
  /** Grey, for items that are out of the way (quiet, finished). */
  muted?: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full",
        muted ? "bg-surface-3 text-muted-foreground" : "tone-fill",
        SIZES[size],
        className
      )}
      style={color && !muted ? ({ "--tone": color, "--tone-text": color, "--tone-foreground": "white" } as CSSProperties) : undefined}
    >
      {/* A static lucide component picked by key, not one created here. */}
      {createElement(resolveItemIcon(icon, ...hints), { strokeWidth: 2.2 })}
    </span>
  );
}
