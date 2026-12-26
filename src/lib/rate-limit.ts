import "server-only";

import { lt, sql } from "drizzle-orm";
import { db } from "@/db/drizzle";
import { rateLimits } from "@/db/schema/schema";

/** At most `max` times per `window` seconds. */
type Rule = { max: number; window: number };

/** Per user: every action that changes something, and on top of that, new skills and sandboxes. */
export const LIMITS = {
  change: { max: 120, window: 60 },
  create: { max: 20, window: 60 },
} satisfies Record<string, Rule>;

/** Chance that a hit also clears out old rows (sign-in keys hold IP addresses, so they shouldn't pile up). */
const CLEANUP_CHANCE = 0.01;

/**
 * Counts one hit on `key` and returns the seconds to wait, 0 when it's within the
 * rule. One statement, so hits at the same moment are all counted. If counting
 * fails, the hit is let through: a broken limiter must not lock anyone out.
 */
export async function hit(key: string, { max, window }: Rule): Promise<number> {
  try {
    const fresh = sql`now() + make_interval(secs => ${window}::int)`;
    const over = sql`${rateLimits.resetAt} <= now()`;
    const [row] = await db
      .insert(rateLimits)
      .values({ key, count: 1, resetAt: fresh })
      .onConflictDoUpdate({
        target: rateLimits.key,
        set: {
          count: sql`case when ${over} then 1 else ${rateLimits.count} + 1 end`,
          resetAt: sql`case when ${over} then ${fresh} else ${rateLimits.resetAt} end`,
        },
      })
      .returning({
        count: rateLimits.count,
        wait: sql<number>`ceil(extract(epoch from ${rateLimits.resetAt} - now()))`.mapWith(Number),
      });
    if (Math.random() < CLEANUP_CHANCE) {
      await db.delete(rateLimits).where(lt(rateLimits.resetAt, sql`now() - interval '1 day'`));
    }
    return row.count > max ? Math.max(1, row.wait) : 0;
  } catch (error) {
    console.error("Rate limit check failed:", error);
    return 0;
  }
}

/**
 * For every Server Action that changes something, right after `requireUser()`:
 * `const busy = await overLimit(userId); if (busy) return busy;`
 * Null when the user is within the limit, otherwise the result to return.
 */
export async function overLimit(
  userId: string,
  kind: "change" | "create" = "change"
): Promise<{ success: false; error: string } | null> {
  const waits = [hit(`change:${userId}`, LIMITS.change)];
  if (kind === "create") waits.push(hit(`create:${userId}`, LIMITS.create));
  const wait = Math.max(...(await Promise.all(waits)));
  if (wait === 0) return null;
  return { success: false, error: `Too many changes at once. Try again in ${wait} second${wait === 1 ? "" : "s"}.` };
}

/** Better Auth's own limits (per IP and path), counted in the same table so every server shares them. */
export const authRateLimitStorage = {
  async consume(key: string, rule: Rule) {
    const wait = await hit(`auth:${key}`, rule);
    return { allowed: wait === 0, retryAfter: wait || null };
  },
};
