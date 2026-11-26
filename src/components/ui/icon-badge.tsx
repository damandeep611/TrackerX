import { createElement } from "react";
import { cn } from "@/lib/utils";
import { resolveItemIcon } from "@/lib/item-icons";

const SIZES = {
  sm: "size-7 [&_svg]:size-3.5",
  md: "size-9 [&_svg]:size-[18px]",
  lg: "size-12 [&_svg]:size-[22px]",
} as const;

/**
 * Round, solid badge with a white icon: the face of a skill or sandbox.
 * `color` is the item's stored accent (data, not a theme token); without one it
 * uses the brand color.
 */
export function IconBadge({
  icon,
  hints = [],
  color,
  size = "md",
  className,
}: {
  icon: string | null | undefined;
  /** Name/category, used to guess an icon when none was picked. */
  hints?: (string | null | undefined)[];
  color?: string;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full text-white shadow-[inset_0_0_0_1px_rgb(255_255_255/0.18),0_4px_12px_-4px_rgb(0_0_0/0.35)]",
        !color && "bg-brand",
        SIZES[size],
        className
      )}
      style={color ? { background: color } : undefined}
    >
      {/* A static lucide component picked by key, not one created here. */}
      {createElement(resolveItemIcon(icon, ...hints), { strokeWidth: 2.2 })}
    </span>
  );
}
