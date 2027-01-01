import BetterSqlite3 from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import {
  LIFTRANK_APPLICATION_ID,
  MIGRATIONS_FOLDER,
  type Db,
} from "./client.ts";

/**
 * The account, its logins and the assistant's API key: left out of a copy, and kept as
 * they are by a restore.
 */
const PRIVATE_TABLES = ["user", "session", "assistant_settings"];
const MIGRATIONS_TABLE = "__drizzle_migrations";
const SQLITE_HEADER = "SQLite format 3\0";

/** Why a file was refused; nothing in the database changed. */
export type RestoreRefusal = "not-liftrank" | "damaged" | "newer" | "rules";

export class RestoreError extends Error {
  readonly reason: RestoreRefusal;

  constructor(reason: RestoreRefusal) {
    super(`backup refused: ${reason}`);
    this.name = "RestoreError";
    this.reason = reason;
  }
}

const quote = (name: string) => `"${name.replaceAll('"', '""')}"`;

/**
 * Opens a database image in memory. Bytes 18 and 19 say whether the file uses a WAL
 * journal, which a database in memory cannot open; a serialized image holds every
 * committed page, so it is marked as an ordinary file instead.
 */
function openImage(image: Uint8Array): BetterSqlite3.Database {
  const bytes = Buffer.from(image);
  bytes[18] = 1;
  bytes[19] = 1;
  return new BetterSqlite3(bytes);
}

/**
 * A copy of the whole database as a SQLite file, without the account, its logins and the
 * assistant's settings. The copy is compacted, so their erased rows leave no trace in its
 * free pages.
 */
export function makeBackup(db: Db): Buffer {
  const copy = openImage(db.$client.serialize());
  try {
    for (const table of PRIVATE_TABLES)
      copy.exec(`DELETE FROM ${quote(table)}`);
    copy.exec("VACUUM");
    return copy.serialize();
  } finally {
    copy.close();
  }
}

/** The tables a restore replaces: every table of the app but the private ones. */
function restoredTables(db: BetterSqlite3.Database): string[] {
  const rows = db
    .prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\' ORDER BY name",
    )
    .all() as { name: string }[];
  return rows
    .map((row) => row.name)
    .filter(
      (name) => name !== MIGRATIONS_TABLE && !PRIVATE_TABLES.includes(name),
    );
}

/** Checks the copy and brings it to this version's tables, or throws `RestoreError`. */
function checkCopy(copy: BetterSqlite3.Database): void {
  if (copy.pragma("integrity_check", { simple: true }) !== "ok") {
    throw new RestoreError("damaged");
  }
  const hasMigrations = copy
    .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?")
    .get(MIGRATIONS_TABLE);
  if (hasMigrations === undefined) throw new RestoreError("not-liftrank");
  const last = copy
    .prepare(`SELECT max(created_at) AS at FROM ${quote(MIGRATIONS_TABLE)}`)
    .get() as { at: number | string | null };
  // Dates, not hashes: a migration regenerated during development leaves an extra row.
  const known = readMigrationFiles({
    migrationsFolder: MIGRATIONS_FOLDER,
  }).map((migration) => migration.folderMillis);
  const at = Number(last.at);
  if (at > Math.max(...known)) throw new RestoreError("newer");
  if (!known.includes(at)) throw new RestoreError("not-liftrank");
  migrate(drizzle(copy), { migrationsFolder: MIGRATIONS_FOLDER });
}

/**
 * Replaces every table but the private ones with the rows of `file`, a copy made by
 * `makeBackup`, all or nothing. Only rows are copied, so the live tables' own rules check
 * each of them and nothing else from the file (triggers, views) is kept.
 */
export function restoreBackup(db: Db, file: Uint8Array): void {
  const header = Buffer.from(file.subarray(0, 100));
  if (
    header.length < 100 ||
    header.toString("latin1", 0, 16) !== SQLITE_HEADER ||
    header.readInt32BE(68) !== LIFTRANK_APPLICATION_ID
  ) {
    throw new RestoreError("not-liftrank");
  }
  let copy: BetterSqlite3.Database;
  try {
    copy = openImage(file);
  } catch {
    throw new RestoreError("damaged");
  }
  try {
    try {
      checkCopy(copy);
    } catch (error) {
      if (error instanceof RestoreError) throw error;
      throw new RestoreError("damaged");
    }
    const live = db.$client;
    const tables = restoredTables(live).map((name) => {
      const columns = (
        live.pragma(`table_info(${quote(name)})`) as { name: string }[]
      ).map((column) => quote(column.name));
      let rows: unknown[][];
      try {
        rows = copy
          .prepare(`SELECT ${columns.join(", ")} FROM ${quote(name)}`)
          .raw()
          .all() as unknown[][];
      } catch {
        throw new RestoreError("rules");
      }
      return { name, columns, rows };
    });
    try {
      live.transaction(() => {
        // Foreign keys wait for the end, so the table order does not matter.
        live.pragma("defer_foreign_keys = ON");
        for (const { name } of tables) live.exec(`DELETE FROM ${quote(name)}`);
        for (const { name, columns, rows } of tables) {
          const insert = live.prepare(
            `INSERT INTO ${quote(name)} (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`,
          );
          for (const row of rows) insert.run(row);
        }
        // Chosen at the provider of the copy, which may not be the one of this instance.
        live.exec("UPDATE assistant_conversations SET model = NULL");
        // Checked here, inside the transaction: a COMMIT refused by a deferred key would
        // leave it open instead of rolling it back.
        if ((live.pragma("foreign_key_check") as unknown[]).length > 0) {
          throw new RestoreError("rules");
        }
      })();
    } catch (error) {
      // A row the live tables refuse; any other failure is not the file's doing.
      if (
        error instanceof BetterSqlite3.SqliteError &&
        error.code.startsWith("SQLITE_CONSTRAINT")
      ) {
        throw new RestoreError("rules");
      }
      throw error;
    }
  } finally {
    copy.close();
  }
}
