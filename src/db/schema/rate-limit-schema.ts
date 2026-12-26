import { index, integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";

/**
 * How often something was done in the current stretch of time (lib/rate-limit.ts).
 * `key` = "change:<user id>", "create:<user id>" or "auth:<ip>|<path>".
 * Rows only matter until `reset_at`; old ones are cleared now and then.
 */
export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  resetAt: timestamp("reset_at", { withTimezone: true }).notNull(),
}, (t) => [index("rate_limits_reset_idx").on(t.resetAt)]);
