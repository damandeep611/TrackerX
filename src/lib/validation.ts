import "server-only";

import { z } from "zod";
import { MAX_TAG_LENGTH } from "@/types/skillDashboardTypes";

/** Postgres uuid (lenient about version bits, like Postgres itself). */
export const zId = z.guid();

/** Trimmed, non-empty string with a max length. */
export const zText = (max: number) => z.string().trim().min(1).max(max);

/** One skill tag. */
export const zSkillTag = zText(MAX_TAG_LENGTH);

/** Optional free text: trimmed, empty becomes null. */
export const zOptionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => (v ? v : null));

/** A link the UI renders as an href: only http(s). */
export const zHttpUrl = z
  .string()
  .trim()
  .max(2048)
  .refine((value) => {
    try {
      const { protocol } = new URL(value);
      return protocol === "https:" || protocol === "http:";
    } catch {
      return false;
    }
  }, "Must be an http(s) URL");

/**
 * The user's local calendar day, "YYYY-MM-DD" (from `localDateKey()` in the browser).
 * Only ±2 days around the server's now are accepted, which covers every time zone.
 */
export const zLocalDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((v) => {
    const t = Date.parse(`${v}T00:00:00Z`);
    return !Number.isNaN(t) && Math.abs(t - Date.now()) <= 2 * 86_400_000;
  }, "Invalid date");

/**
 * A calendar date key "YYYY-MM-DD" for any past day (tracker history edits),
 * up to 2 days ahead of the server's now (time zones). Not before 2020.
 */
export const zDateKey = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((v) => {
    const t = Date.parse(`${v}T00:00:00Z`);
    return (
      !Number.isNaN(t) &&
      new Date(t).toISOString().slice(0, 10) === v &&
      t >= Date.UTC(2020, 0, 1) &&
      t - Date.now() <= 2 * 86_400_000
    );
  }, "Invalid date");

export class ValidationError extends Error {
  constructor(message = "Invalid input") {
    super(message);
    this.name = "ValidationError";
  }
}

/** Parse Server Action input or throw a ValidationError (no internals leaked). */
export function parseInput<T extends z.ZodType>(schema: T, input: unknown): z.infer<T> {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new ValidationError(result.error.issues[0]?.message ?? "Invalid input");
  }
  return result.data;
}

/** Like parseInput, but returns null instead of throwing (for actions that return `{ success, error }`). */
export function tryParseInput<T extends z.ZodType>(schema: T, input: unknown): z.infer<T> | null {
  const result = schema.safeParse(input);
  return result.success ? result.data : null;
}
