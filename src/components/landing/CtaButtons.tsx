import Link from "next/link";
import { Button } from "@/components/ui/button";

/** Signed in → the dashboard; signed out → the sign-in page. */
export function PrimaryCta({ signedIn }: { signedIn: boolean }) {
  return (
    <Button asChild size="lg" className="h-[46px] rounded-full px-6 text-[15px] transition-[background-color,translate] duration-200 hover:-translate-y-0.5">
      <Link href={signedIn ? "/dashboard" : "/sign-in"}>{signedIn ? "Open dashboard" : "Start with today"}</Link>
    </Button>
  );
}
