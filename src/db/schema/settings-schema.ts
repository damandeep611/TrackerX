import { boolean, integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { user } from "./auth-schema";

/** One row per user, written on the first change; no row = `DEFAULT_SETTINGS` (types/settings.ts). */
export const userSettings = pgTable("user_settings", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  /** New days start with the usual hours below; off = the window is set by hand each day. */
  usualHoursOn: boolean("usual_hours_on").default(false).notNull(),
  /** Minutes after local midnight (0–1439). Kept while the switch is off. */
  usualFrom: integer("usual_from").default(540).notNull(),
  usualMinutes: integer("usual_minutes").default(540).notNull(),
  showSandboxes: boolean("show_sandboxes").default(true).notNull(),
  showNote: boolean("show_note").default(true).notNull(),
  showStartTimes: boolean("show_start_times").default(true).notNull(),
  /** Keys from lib/appearance.ts. */
  accent: text("accent").default("green").notNull(),
  fillStyle: text("fill_style").default("light").notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});
