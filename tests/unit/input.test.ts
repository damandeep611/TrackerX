import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { safeNext, signInHref } from "@/lib/safe-next";
import { zDateKey, zHttpUrl, zId, zLocalDate, zOptionalText, zText } from "@/lib/validation";

const takes = (schema: { safeParse: (v: unknown) => { success: boolean } }, v: unknown) => schema.safeParse(v).success;

describe("where sign-in sends you", () => {
  it.each(["/dashboard", "/dashboard/sandbox", "/dashboard?tab=history", "/dashboard#x"])("keeps %s", (p) => expect(safeNext(p)).toBe(p));
  it.each([
    null, "", "/", "/sign-in", "/dashboardx", "https://evil.example", "//evil.example", "/dashboard//evil.example", "/dashboard\\evil", "javascript:alert(1)",
  ])("turns %s into /dashboard", (p) => expect(safeNext(p)).toBe("/dashboard"));
  it("goes into the link", () => {
    expect(signInHref("/dashboard/sandbox")).toBe("/sign-in?next=%2Fdashboard%2Fsandbox");
    expect(signInHref("https://evil.example")).toBe("/sign-in");
  });
});

describe("dates from the browser", () => {
  beforeEach(() => void vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-16T15:00:00Z") }));
  afterEach(() => void vi.useRealTimers());

  it("a time entry's day is within 2 days of now", () => {
    expect(["2026-12-15", "2026-12-16", "2026-12-18"].map((d) => takes(zLocalDate, d))).toEqual([true, true, true]);
    expect(["2026-12-13", "2026-12-19", "16-12-2026", "2026-13-01"].map((d) => takes(zLocalDate, d))).toEqual([false, false, false, false]);
  });
  it("a tracker day is a real day from 2020 on", () => {
    expect(["2020-01-01", "2026-12-18"].map((d) => takes(zDateKey, d))).toEqual([true, true]);
    expect(["2019-12-31", "2026-12-19", "2026-02-30", "today"].map((d) => takes(zDateKey, d))).toEqual([false, false, false, false]);
  });
});

describe("text, ids and links", () => {
  it("text is trimmed and not empty; optional text becomes null", () => {
    expect(zText(5).parse("  abc ")).toBe("abc");
    expect([takes(zText(5), "   "), takes(zText(5), "abcdef")]).toEqual([false, false]);
    expect([zOptionalText(5).parse("  "), zOptionalText(5).parse(undefined)]).toEqual([null, null]);
  });
  it("ids are uuids", () => expect([takes(zId, crypto.randomUUID()), takes(zId, "1 or 1=1")]).toEqual([true, false]));
  it("links are http(s) only", () => {
    expect(["https://a.example", "http://a.example/x?y=1"].map((u) => takes(zHttpUrl, u))).toEqual([true, true]);
    expect(["javascript:alert(1)", "data:text/html,x", "a.example"].map((u) => takes(zHttpUrl, u))).toEqual([false, false, false]);
  });
});
