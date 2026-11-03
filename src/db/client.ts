import { fileURLToPath } from "node:url";
import BetterSqlite3 from "better-sqlite3";
import {
  drizzle,
  type BetterSQLite3Database,
} from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import * as schema from "./schema.ts";

export type Db = BetterSQLite3Database<typeof schema>;

const MIGRATIONS_FOLDER = fileURLToPath(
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
  if (path !== ":memory:") sqlite.pragma("journal_mode = WAL");
  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
  return { db, close: () => sqlite.close() };
}
