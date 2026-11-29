import { fileURLToPath } from "node:url";
import BetterSqlite3 from "better-sqlite3";
import {
  drizzle,
  type BetterSQLite3Database,
} from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import * as schema from "./schema.ts";

export type Db = BetterSQLite3Database<typeof schema> & {
  readonly $client: BetterSqlite3.Database;
};

/**
 * Written at offset 68 of the file header, so a file can be told apart as a Liftrank
 * database: the letters `LFRK` read as a big-endian 32-bit integer.
 */
export const LIFTRANK_APPLICATION_ID = 0x4c46524b;

export const MIGRATIONS_FOLDER = fileURLToPath(
  new URL("../../drizzle", import.meta.url),
);

/** An open database and the way to close it. */
export interface OpenDatabase {
  readonly db: Db;
  close(): void;
}

/**
 * Opens (or creates) the SQLite file at `path`, or an in-memory database for
 * `":memory:"`, and applies pending migrations.
 */
export function openDatabase(path: string): OpenDatabase {
  const sqlite = new BetterSqlite3(path);
  sqlite.pragma("foreign_keys = ON");
  sqlite.pragma(`application_id = ${String(LIFTRANK_APPLICATION_ID)}`);
  if (path !== ":memory:") sqlite.pragma("journal_mode = WAL");
  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
  return { db, close: () => sqlite.close() };
}
