import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { types, type Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import { migrate } from "drizzle-orm/neon-serverless/migrator";
import * as authSchema from "@/db/schema/auth-schema";
import * as mainSchema from "@/db/schema/schema";

/**
 * A real Postgres in memory, built from the files in migrations/. It never
 * connects anywhere: DATABASE_URL isn't read.
 *
 * It sits behind the same Drizzle driver the app uses, and hands values back the
 * way that driver gets them from Neon (a count is a string, `rowCount` is set),
 * so a missing `mapWith(Number)` fails here too.
 */
type QueryConfig = {
  text: string;
  values?: unknown[];
  rowMode?: "array";
  types?: { getTypeParser: (oid: number, format?: "text") => (value: string) => unknown };
};

// The built-in types plus the array types the app's queries can return.
const OIDS = [...Object.values(types.builtins).filter((v) => typeof v === "number"), 1005, 1007, 1009, 1015, 1016, 1115, 1182, 1185, 2951];
const asSent = Object.fromEntries(OIDS.map((oid) => [oid, (value: unknown) => value as string]));

function toWire(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

class MemoryClient {
  constructor(private readonly pg: PGlite) {}

  async query(config: QueryConfig | string, values?: unknown[]) {
    const q = typeof config === "string" ? { text: config } : config;
    const parserFor = q.types?.getTypeParser ?? ((oid: number) => types.getTypeParser(oid, "text"));
    const options = {
      rowMode: q.rowMode,
      serializers: asSent,
      parsers: Object.fromEntries(OIDS.map((oid) => [oid, parserFor(oid, "text")])),
    };
    const result = await this.pg.query(q.text, (values ?? q.values ?? []).map(toWire), options).catch((error) => {
      // PGlite hangs the options above on the error, which fills the screen when a test fails.
      delete error.queryOptions;
      throw error;
    });
    return { rows: result.rows, fields: result.fields, rowCount: result.affectedRows || result.rows.length };
  }
}

const client = new MemoryClient(new PGlite());

export const db = drizzle(client as unknown as Pool, { schema: { ...authSchema, ...mainSchema } });

await migrate(db, { migrationsFolder: fileURLToPath(new URL("../../migrations", import.meta.url)) });
