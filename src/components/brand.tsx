import { cn } from "@/lib/utils";

export const APP_NAME = "clockeden";

/** The app's mark + name, shared by the sidebar, landing page and sign-in screen. Matches app/icon.svg. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={cn("size-7 shrink-0", className)}
      aria-hidden
    >
      {/* Inverts with the theme: dark tile in light mode, light tile in dark mode. */}
      <rect width="64" height="64" rx="15" className="fill-foreground" />
      <g fill="none" strokeLinecap="round">
        <circle cx="32" cy="32" r="19" strokeWidth="6" className="stroke-background/15" />
        <circle
          cx="32"
          cy="32"
          r="19"
          strokeWidth="6"
          pathLength={100}
          strokeDasharray="70 100"
          transform="rotate(-90 32 32)"
          className="stroke-brand"
        />
        <path d="M32 32V20.5M32 32l7.5 4.5" strokeWidth="4.5" strokeLinejoin="round" className="stroke-background" />
      </g>
      <circle cx="32" cy="32" r="3.25" className="fill-background" />
    </svg>
  );
}

export function Brand({ hideName = false, className }: { hideName?: boolean; className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <BrandMark />
      {hideName ? (
        <span className="sr-only">{APP_NAME}</span>
      ) : (
        <span className="text-[15px] font-semibold tracking-tight text-foreground">{APP_NAME}</span>
      )}
    </span>
  );
}
