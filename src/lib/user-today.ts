import "server-only";

import { cookies } from "next/headers";

/**
 * The user's IANA time zone is stored in the `tz` cookie by
 * `components/dashboard/TimeZoneCookie` so the server can tell which calendar
 * day it is for them. Falls back to UTC until the cookie exists.
 */
export const TZ_COOKIE = "tz";

function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

async function userZone(): Promise<string> {
  const tz = (await cookies()).get(TZ_COOKIE)?.value;
  return tz && tz.length <= 64 && isValidTimeZone(tz) ? tz : "UTC";
}

/** The user's local date ("YYYY-MM-DD") and minute of the day (0–1439), right now. */
export async function getUserNow(): Promise<{ date: string; minute: number }> {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: await userZone(),
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "0";
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    minute: (Number(get("hour")) % 24) * 60 + Number(get("minute")),
  };
}

/** The user's current calendar date as a Date at UTC midnight (matches how logged_date is stored). */
export async function getUserToday(): Promise<Date> {
  const zone = await userZone();
  const key = new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  return new Date(`${key}T00:00:00.000Z`);
}
