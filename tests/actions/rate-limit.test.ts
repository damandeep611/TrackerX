import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { describe, expect, it, vi } from "vitest";
import { createSandbox, getSandboxes } from "@/actions/sandboxActions";
import { addBacklogItem, getTrackerBacklog } from "@/actions/trackerActions";
import * as authSchema from "@/db/schema/auth-schema";
import { rateLimits } from "@/db/schema/schema";
import { authRateLimitStorage, hit, LIMITS } from "@/lib/rate-limit";
import { signIn } from "../support/session";
import { ALICE, BOB, db, freshWorld, NOW, ok, refused, sql } from "../support/world";

freshWorld();

const wait = (seconds: number) => vi.setSystemTime(Date.now() + seconds * 1000);

describe("hit", () => {
  const rule = { max: 3, window: 60 };

  it("lets `max` through, then says how long to wait, then starts over", async () => {
    expect([await hit("k", rule), await hit("k", rule), await hit("k", rule)]).toEqual([0, 0, 0]);
    wait(15);
    expect(await hit("k", rule)).toBe(45);
    expect(await hit("other", rule)).toBe(0);
    wait(44);
    expect(await hit("k", rule)).toBe(1);
    wait(1);
    expect([await hit("k", rule), await hit("k", rule), await hit("k", rule)]).toEqual([0, 0, 0]);
    expect(await hit("k", rule)).toBe(60);
  });

  it("clears out old rows", async () => {
    await hit("old", rule);
    wait(2 * 86_400);
    const random = vi.spyOn(Math, "random").mockReturnValue(0);
    await hit("new", rule);
    random.mockRestore();
    expect((await db.select().from(rateLimits)).map((r) => r.key)).toEqual(["new"]);
  });

  it("lets everything through when it can't count", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    await db.execute(sql`alter table rate_limits rename to rate_limits_gone`);
    try {
      await ok(addBacklogItem({ title: "still saved" }));
    } finally {
      await db.execute(sql`alter table rate_limits_gone rename to rate_limits`);
    }
    expect(quiet).toHaveBeenCalled();
    quiet.mockRestore();
    expect(await getTrackerBacklog()).toHaveLength(1);
  });
});

describe("a user's changes", () => {
  it("stop at the limit, for that user only, until the minute is over", async () => {
    const add = () => addBacklogItem({ title: "x" });
    for (let i = 0; i < LIMITS.change.max; i++) expect((await add()).success).toBe(true);
    expect(await refused(add())).toBe("Too many changes at once. Try again in 60 seconds.");
    expect(await getTrackerBacklog()).toHaveLength(LIMITS.change.max);
    signIn(BOB);
    await ok(add());
    signIn(ALICE);
    wait(58);
    expect(await refused(add())).toBe("Too many changes at once. Try again in 1 second.");
    wait(1);
    await ok(add());
  });

  it("new sandboxes stop earlier than other changes", async () => {
    const create = () => createSandbox({ name: "x", targetHours: 1 });
    for (let i = 0; i < LIMITS.create.max; i++) expect((await create()).success).toBe(true);
    expect(await refused(create())).toMatch(/^Too many changes/);
    expect((await getSandboxes()).sandboxes).toHaveLength(LIMITS.create.max);
    await ok(addBacklogItem({ title: "other changes still work" }));
  });
});

describe("sign-in", () => {
  it("is limited per address, counted in the database", async () => {
    // The same options as lib/auth.ts, switched on (it's off outside production).
    const auth = betterAuth({
      baseURL: "http://localhost:3000",
      secret: "only-for-this-test-only-for-this-test",
      database: drizzleAdapter(db, { provider: "pg", schema: authSchema }),
      socialProviders: { google: { clientId: "id", clientSecret: "secret" } },
      rateLimit: { enabled: true, customStorage: authRateLimitStorage },
    });
    const start = async (ip: string) => {
      const response = await auth.handler(
        new Request("http://localhost:3000/api/auth/sign-in/social", {
          method: "POST",
          headers: { "content-type": "application/json", origin: "http://localhost:3000", "x-forwarded-for": ip },
          body: JSON.stringify({ provider: "google", callbackURL: "/dashboard" }),
        })
      );
      return response.status;
    };
    const one = "203.0.113.7";
    expect([await start(one), await start(one), await start(one), await start(one)]).toEqual([200, 200, 200, 429]);
    expect(await start("203.0.113.8")).toBe(200);
    vi.setSystemTime(NOW.getTime() + 11_000);
    expect(await start(one)).toBe(200);
  });
});
