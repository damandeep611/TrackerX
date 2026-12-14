import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Signed in → "Open dashboard"; signed out → one-click Google sign-in. */
export function PrimaryCta({
  signedIn,
  size = "lg",
  className,
}: {
  signedIn: boolean;
  size?: "default" | "lg";
  className?: string;
}) {
  if (signedIn) {
    return (
      <Button asChild size={size} className={cn("group/cta", className)}>
        <Link href="/dashboard">
          Open dashboard
          <ArrowRight className="transition-transform duration-200 group-hover/cta:translate-x-0.5" />
        </Link>
      </Button>
    );
  }
  return <GoogleSignInButton size={size} className={cn(className)} />;
}
