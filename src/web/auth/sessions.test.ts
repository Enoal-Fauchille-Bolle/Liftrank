import { afterEach, describe, expect, it } from "vitest";
import { openDatabase, type OpenDatabase } from "../../db/client.ts";
import { session } from "../../db/schema.ts";
import {
  createSession,
  deleteAllSessions,
  deleteExpiredSessions,
  deleteSession,
  isSessionValid,
  SESSION_LIFETIME_DAYS,
} from "./sessions.ts";

const open: OpenDatabase[] = [];
afterEach(() => {
  for (const database of open.splice(0)) database.close();
});

function memoryDb() {
  const database = openDatabase(":memory:");
  open.push(database);
  return database.db;
}

const START = new Date("2026-11-04T10:00:00Z");
const daysAfter = (days: number, extraMs = 0) =>
  new Date(START.getTime() + days * 86_400_000 + extraMs);

describe("sessions", () => {
  it("accepts a new session", () => {
    const db = memoryDb();
    const token = createSession(db, START);
    expect(isSessionValid(db, token, START)).toBe(true);
  });

  it("refuses a token that was never issued", () => {
    const db = memoryDb();
    createSession(db, START);
    expect(isSessionValid(db, "unknown", START)).toBe(false);
  });

  it("expires exactly after the fixed lifetime", () => {
    const db = memoryDb();
    const token = createSession(db, START);
    expect(
      isSessionValid(db, token, daysAfter(SESSION_LIFETIME_DAYS, -1000)),
    ).toBe(true);
    expect(isSessionValid(db, token, daysAfter(SESSION_LIFETIME_DAYS))).toBe(
      false,
    );
  });

  it("stores a hash of the token, never the token", () => {
    const db = memoryDb();
    const token = createSession(db, START);
    const rows = db.select().from(session).all();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.id).not.toBe(token);
    expect(rows[0]?.id).toMatch(/^[0-9a-f]{64}$/);
    expect(rows[0]).toMatchObject({
      createdAt: "2026-11-04T10:00:00Z",
      expiresAt: "2026-11-11T10:00:00Z",
    });
  });

  it("gives each session its own token", () => {
    const db = memoryDb();
    expect(createSession(db, START)).not.toBe(createSession(db, START));
  });

  it("ends a session on logout and leaves the others", () => {
    const db = memoryDb();
    const first = createSession(db, START);
    const second = createSession(db, START);
    deleteSession(db, first);
    expect(isSessionValid(db, first, START)).toBe(false);
    expect(isSessionValid(db, second, START)).toBe(true);
  });

  it("ends every session at once", () => {
    const db = memoryDb();
    const tokens = [createSession(db, START), createSession(db, START)];
    deleteAllSessions(db);
    expect(db.select().from(session).all()).toHaveLength(0);
    for (const token of tokens) {
      expect(isSessionValid(db, token, START)).toBe(false);
    }
  });

  it("removes only the expired sessions", () => {
    const db = memoryDb();
    const old = createSession(db, START);
    const recent = createSession(db, daysAfter(5));
    deleteExpiredSessions(db, daysAfter(SESSION_LIFETIME_DAYS));
    expect(db.select().from(session).all()).toHaveLength(1);
    expect(isSessionValid(db, old, START)).toBe(false);
    expect(isSessionValid(db, recent, daysAfter(6))).toBe(true);
  });
});
