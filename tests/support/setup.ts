import { vi } from "vitest";
import { session } from "./session";

/**
 * Only the edges are replaced: the database (in memory), who is signed in, and
 * the request's cookies and headers. Everything in between is the real code.
 * The factories run on first import, so tests of pure helpers start no database.
 */
vi.mock("@/db/drizzle", async () => ({ db: (await import("./db")).db }));

vi.mock("@/lib/auth", () => ({
  auth: { api: { getSession: async () => (session.userId ? { user: { id: session.userId } } : null) } },
}));

vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({
    get: (name: string) => (name === "tz" && session.timeZone ? { name, value: session.timeZone } : undefined),
  }),
}));
