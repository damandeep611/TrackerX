/** For the hooks and components that call Server Actions. */

/** Waits for an action and throws its error, so React Query rolls the change back. */
export async function unwrap<T extends { success: boolean; error?: string }>(p: Promise<T>) {
  const r = await p;
  if (!r.success) throw new Error(r.error || "Something went wrong");
  return r as Extract<T, { success: true }>;
}

/**
 * What to say in the toast: the action's own message ("Too many changes at
 * once…"), or `fallback` when the server crashed (Next.js hides that message and
 * leaves a digest) or there is none.
 */
export function errorText(error: unknown, fallback: string): string {
  return error instanceof Error && error.message && !("digest" in error) ? error.message : fallback;
}
