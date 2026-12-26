import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Same clock zone everywhere (the server runs in UTC); set before the workers start.
process.env.TZ = "UTC";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@": at("./src"),
      // The real one throws outside React Server Components.
      "server-only": at("./node_modules/server-only/empty.js"),
    },
  },
  test: {
    include: ["tests/**/*.test.ts"],
    setupFiles: ["./tests/support/setup.ts"],
    // The first test of a file also starts its database.
    hookTimeout: 60_000,
    testTimeout: 20_000,
  },
});
