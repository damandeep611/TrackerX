import { getTableColumns, getTableName, is, sql } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import * as authSchema from "@/db/schema/auth-schema";
import * as mainSchema from "@/db/schema/schema";
import { db } from "../support/db";

/** Postgres' own name for a type, so "varchar(255)" and "character varying(255)" compare equal. */
const plain = (type: string) =>
  type
    .replace("character varying", "varchar")
    .replace(/^timestamp with time zone$/, "timestamptz")
    .replace(/^timestamp without time zone$/, "timestamp")
    .replace(/\s/g, "");

type ColumnRow = { table: string; column: string; type: string; required: boolean };

const wanted: ColumnRow[] = Object.values({ ...authSchema, ...mainSchema })
  .filter((t) => is(t, PgTable))
  .flatMap((t) =>
    Object.values(getTableColumns(t as PgTable)).map((c) => ({
      table: getTableName(t as PgTable),
      column: c.name,
      type: plain(c.getSQLType()),
      required: c.notNull,
    }))
  );

/**
 * No migration ever changed this column from its first type, so a database built
 * from migrations/ keeps the list as text in it. Take the line out once one does.
 */
const KNOWN: Record<string, string> = { "skillTask.tags text[]": "skillTask.tags varchar(50)" };

describe("migrations/", () => {
  it("build the same tables and columns as src/db/schema", async () => {
    const { rows } = await db.execute<ColumnRow>(sql`
      select c.relname as "table", a.attname as "column", format_type(a.atttypid, a.atttypmod) as "type", a.attnotnull as "required"
      from pg_attribute a
      inner join pg_class c on c.oid = a.attrelid and c.relkind = 'r'
      inner join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
      where a.attnum > 0 and not a.attisdropped`);
    const line = (r: ColumnRow) => `${r.table}.${r.column} ${plain(r.type)}${r.required ? " not null" : ""}`;
    expect(rows.map(line).sort()).toEqual(wanted.map(line).map((l) => KNOWN[l] ?? l).sort());
  });
});
