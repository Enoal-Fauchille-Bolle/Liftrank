import { cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import BetterSqlite3 from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { afterEach, describe, expect, it } from "vitest";
import { fillEveryTable } from "../test-support/full-db.ts";
import {
  loadAssistantAccess,
  saveAssistantAccess,
} from "./assistant-settings.ts";
import { makeBackup, RestoreError, restoreBackup } from "./backup.ts";
import {
  LIFTRANK_APPLICATION_ID,
  MIGRATIONS_FOLDER,
  openDatabase,
  type Db,
  type OpenDatabase,
} from "./client.ts";
import * as t from "./schema.ts";
import { SecretBox } from "./secret-box.ts";

const open: OpenDatabase[] = [];
const folders: string[] = [];
afterEach(() => {
  for (const database of open.splice(0)) database.close();
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true });
});

function emptyDb(): Db {
  const database = openDatabase(":memory:");
  open.push(database);
  return database.db;
}

function fullDb(): Db {
  const db = emptyDb();
  fillEveryTable(db);
  return db;
}

/** Every table a backup holds, as rows, to compare two databases. */
function snapshot(db: Db): Record<string, unknown[]> {
  const names = (
    db.$client
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT IN ('user', 'session', 'assistant_settings', 'sqlite_sequence', '__drizzle_migrations') ORDER BY name",
      )
      .all() as { name: string }[]
  ).map((row) => row.name);
  return Object.fromEntries(
    names.map((name) => [
      name,
      db.$client.prepare(`SELECT * FROM "${name}" ORDER BY rowid`).all(),
    ]),
  );
}

/** Edits a copy as a person with a SQLite tool could, keys off. */
function edited(file: Buffer, sql: string): Buffer {
  const copy = new BetterSqlite3(file);
  copy.pragma("foreign_keys = OFF");
  copy.exec(sql);
  const out = copy.serialize();
  copy.close();
  return out;
}

function refusal(db: Db, file: Uint8Array): string | undefined {
  try {
    restoreBackup(db, file);
  } catch (error) {
    if (error instanceof RestoreError) return error.reason;
    throw error;
  }
  return undefined;
}

describe("makeBackup", () => {
  it("is a Liftrank SQLite file without the account", () => {
    const db = fullDb();
    const file = makeBackup(db);
    expect(file.toString("latin1", 0, 16)).toBe("SQLite format 3\0");
    expect(file.readInt32BE(68)).toBe(LIFTRANK_APPLICATION_ID);
    const copy = new BetterSqlite3(file);
    expect(copy.prepare("SELECT count(*) AS n FROM user").get()).toEqual({
      n: 0,
    });
    expect(copy.prepare("SELECT count(*) AS n FROM session").get()).toEqual({
      n: 0,
    });
    copy.close();
  });

  it("leaves no trace of the erased account in its bytes", () => {
    const db = fullDb();
    db.update(t.user).set({ passwordHash: "scrypt$secret-hash-text" }).run();
    expect(makeBackup(db).includes("secret-hash-text")).toBe(false);
  });

  it("holds neither the assistant's API key nor its settings", () => {
    const db = emptyDb();
    saveAssistantAccess(db, new SecretBox(), {
      provider: "compatible",
      address: "https://ai.example/v1",
      apiKey: "secret-api-key",
      model: "example-model",
    });
    const { apiKey } = db.select().from(t.assistantSettings).get() ?? {};
    if (!apiKey) throw new Error("no key saved");
    const file = makeBackup(db);
    for (const trace of [
      apiKey,
      "secret-api-key",
      "ai.example",
      "example-model",
    ]) {
      expect(file.includes(trace)).toBe(false);
    }
  });

  it("reads a database kept in a WAL file", () => {
    const folder = mkdtempSync(join(tmpdir(), "liftrank-"));
    folders.push(folder);
    const database = openDatabase(join(folder, "liftrank.db"));
    open.push(database);
    fillEveryTable(database.db);
    const target = emptyDb();
    restoreBackup(target, makeBackup(database.db));
    expect(snapshot(target)).toEqual(snapshot(database.db));
  });
});

describe("restoreBackup", () => {
  it("puts back every table but the account, which stays as it is", () => {
    const source = fullDb();
    const target = emptyDb();
    target
      .insert(t.user)
      .values({
        id: 1,
        username: "other",
        passwordHash: "other-hash",
        createdAt: "2026-02-01T10:00",
      })
      .run();
    restoreBackup(target, makeBackup(source));
    expect(snapshot(target)).toEqual(snapshot(source));
    expect(target.select().from(t.user).all()).toEqual([
      expect.objectContaining({
        username: "other",
        passwordHash: "other-hash",
      }),
    ]);
    expect(target.select().from(t.session).all()).toEqual([]);
  });

  it("keeps the assistant's settings of the instance", () => {
    const box = new SecretBox();
    const target = emptyDb();
    saveAssistantAccess(target, box, { provider: "openai", apiKey: "mine" });
    restoreBackup(target, makeBackup(fullDb()));
    expect(loadAssistantAccess(target, box)).toMatchObject({
      provider: "openai",
      apiKey: "mine",
    });
  });

  it("replaces what was there", () => {
    const target = fullDb();
    restoreBackup(target, makeBackup(emptyDb()));
    for (const rows of Object.values(snapshot(target)))
      expect(rows).toEqual([]);
    expect(target.select().from(t.user).all()).toHaveLength(1);
  });

  it("leaves the models of the conversations to the settings", () => {
    const source = fullDb();
    source.update(t.assistantConversations).set({ model: "large" }).run();
    const target = fullDb();
    restoreBackup(target, makeBackup(source));
    const rows = target.select().from(t.assistantConversations).all();
    expect(rows.map(({ model }) => model)).toEqual([null]);
  });

  it("brings a copy made by an older version up to date", () => {
    // The migrations folder of an older version: the four newest migrations left out,
    // so the copy has no draft, pending level or conversation table.
    const folder = mkdtempSync(join(tmpdir(), "liftrank-"));
    folders.push(folder);
    cpSync(MIGRATIONS_FOLDER, folder, { recursive: true });
    const journalPath = join(folder, "meta", "_journal.json");
    const journal = JSON.parse(readFileSync(journalPath, "utf8")) as {
      entries: unknown[];
    };
    journal.entries.splice(-4);
    writeFileSync(journalPath, JSON.stringify(journal));
    const old = new BetterSqlite3(":memory:");
    old.pragma(`application_id = ${String(LIFTRANK_APPLICATION_ID)}`);
    migrate(drizzle(old), { migrationsFolder: folder });
    old.exec(
      "INSERT INTO bodyweights (date, bodyweight) VALUES ('2025-03-01', 80)",
    );
    const file = old.serialize();
    old.close();

    const target = fullDb();
    restoreBackup(target, file);
    expect(target.select().from(t.bodyweights).all()).toEqual([
      { date: "2025-03-01", bodyweight: 80 },
    ]);
    expect(target.select().from(t.sets).all()).toEqual([]);
    expect(target.select().from(t.assistantConversations).all()).toEqual([]);
  });

  describe("refuses, and changes nothing,", () => {
    it.each<[string, (file: Buffer) => Uint8Array, string]>([
      [
        "a file that is not a database",
        () => Buffer.from("date,exercise\n"),
        "not-liftrank",
      ],
      ["an empty file", () => new Uint8Array(), "not-liftrank"],
      [
        "a database of another application",
        (file) => {
          const other = Buffer.from(file);
          other.writeInt32BE(0, 68);
          return other;
        },
        "not-liftrank",
      ],
      [
        "a Liftrank file without migrations",
        (file) => edited(file, "DROP TABLE __drizzle_migrations"),
        "not-liftrank",
      ],
      [
        "an unknown migration date",
        (file) =>
          edited(file, "UPDATE __drizzle_migrations SET created_at = 5"),
        "not-liftrank",
      ],
      [
        "a copy made by a newer version",
        (file) =>
          edited(
            file,
            "INSERT INTO __drizzle_migrations (hash, created_at) VALUES ('x', 99999999999999)",
          ),
        "newer",
      ],
      [
        "a damaged file",
        (file) => {
          const damaged = Buffer.from(file);
          damaged.fill(0xff, 4096, 8192);
          return damaged;
        },
        "damaged",
      ],
      [
        "rows that break a foreign key",
        (file) => edited(file, "DELETE FROM exercises"),
        "rules",
      ],
      [
        "rows that break a check",
        (file) =>
          edited(
            file,
            "DROP TABLE bodyweights; CREATE TABLE bodyweights (date text, bodyweight real); INSERT INTO bodyweights VALUES ('soon', -1)",
          ),
        "rules",
      ],
    ])("%s", (_, change, reason) => {
      const target = fullDb();
      const before = snapshot(target);
      expect(refusal(target, change(makeBackup(fullDb())))).toBe(reason);
      expect(snapshot(target)).toEqual(before);
    });
  });
});
