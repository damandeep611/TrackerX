import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertCircle, ChevronLeft } from "lucide-react";
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton";
import { SampleDay } from "@/components/auth/SampleDay";
import { BrandMark } from "@/components/brand";
import { getCurrentUser } from "@/lib/require-user";
import { safeNext } from "@/lib/safe-next";

export const metadata: Metadata = { title: "Sign in" };

/** Better Auth OAuth error codes → something a person can act on. */
function errorMessage(code: string): string {
  switch (code) {
    case "access_denied":
      return "Sign-in was cancelled on Google's side. Try again when you're ready.";
    case "state_mismatch":
    case "please_restart_the_process":
    case "invalid_callback_request":
      return "That sign-in attempt expired. Start again below.";
    case "account_not_linked":
      return "This Google account couldn't be linked to an existing account.";
    default:
      return "Sign-in didn't complete. Please try again.";
  }
}

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const { next: rawNext, error } = await searchParams;
  const next = safeNext(rawNext);
  // Already signed in: go straight where they were heading.
  if (await getCurrentUser()) redirect(next);

  return (
    <div className="grid min-h-dvh bg-background text-foreground lg:grid-cols-2">
      <div className="flex flex-col px-6 py-6 sm:px-10">
        <Link
          href="/"
          className="inline-flex w-fit items-center gap-0.5 rounded-sm text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring"
        >
          <ChevronLeft className="size-4" aria-hidden />
          Home
        </Link>

        <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-14">
          <div className="landing-rise">
            <BrandMark className="size-10" />
            <h1 className="mt-6 text-[32px] leading-[1.15] font-semibold tracking-tight">Sign in to clockeden</h1>
            <p className="mt-2.5 max-w-[40ch] text-[15px] text-muted-foreground">
              Plan the day, write down where the time went, and see it add up.
            </p>
          </div>

          <div className="landing-rise mt-7" style={{ animationDelay: "120ms" }}>
            {error && (
              <p role="alert" className="mb-4 flex items-start gap-2 rounded-xl bg-danger-soft px-3.5 py-2.5 text-sm text-danger">
                <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>
                  {errorMessage(error)}
                  <span className="mt-0.5 block font-mono text-xs break-all opacity-70">{error.slice(0, 60)}</span>
                </span>
              </p>
            )}
            <GoogleSignInButton next={next} className="h-[46px] rounded-full px-6 text-[15px]" />
            <p className="mt-6 max-w-[46ch] text-[13px] text-muted-foreground">
              We use your name, email and photo for your profile. Everything you track is shown only to you.
            </p>
          </div>
        </main>
      </div>

      <div className="grid place-content-center border-border bg-card px-6 py-12 max-lg:border-t lg:border-l">
        <SampleDay />
      </div>
    </div>
  );
}
