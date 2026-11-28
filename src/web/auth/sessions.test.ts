import { afterEach, describe, expect, it } from "vitest";
import { openDatabase, type OpenDatabase } from "../../db/client.ts";
import { session } from "../../db/schema.ts";
import {
  createSession,
  deleteAllSessions,
  deleteExpiredSessions,
  deleteOtherSessions,
  deleteSession,
  deleteSessionById,
  findSession,
  isSessionValid,
  listSessions,
  SESSION_LIFETIME_DAYS,
  sessionIdOf,
  touchSession,
  USER_AGENT_MAX,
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
      userAgent: "",
      lastSeenAt: "2026-11-04T10:00:00Z",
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

  it("saves the browser's text at login, cut to its maximum", () => {
    const db = memoryDb();
    const token = createSession(db, START, `Firefox/133.0 ${"é".repeat(600)}`);
    const saved = findSession(db, token, START)?.userAgent ?? "";
    expect(Array.from(saved)).toHaveLength(USER_AGENT_MAX);
    expect(saved.startsWith("Firefox/133.0 é")).toBe(true);
  });

  it("saves the last use at most once a minute", () => {
    const db = memoryDb();
    const token = createSession(db, START, "Firefox/133.0");
    const seen = (at: Date) => {
      const row = findSession(db, token, at);
      if (row === undefined) throw new Error("session lost");
      touchSession(db, row, "Firefox/133.0", at);
      return findSession(db, token, at)?.lastSeenAt;
    };
    expect(seen(new Date(START.getTime() + 59_000))).toBe(
      "2026-11-04T10:00:00Z",
    );
    expect(seen(new Date(START.getTime() + 60_000))).toBe(
      "2026-11-04T10:01:00Z",
    );
  });

  it("fills a login made before the browser and last use were recorded", () => {
    const db = memoryDb();
    const token = createSession(db, START);
    db.update(session).set({ userAgent: null, lastSeenAt: null }).run();
    const old = findSession(db, token, START);
    if (old === undefined) throw new Error("session lost");
    touchSession(db, old, "Firefox/133.0", daysAfter(1));
    expect(findSession(db, token, daysAfter(1))).toMatchObject({
      userAgent: "Firefox/133.0",
      lastSeenAt: "2026-11-05T10:00:00Z",
    });
  });

  it("keeps the text saved at login when a later request sends another", () => {
    const db = memoryDb();
    const token = createSession(db, START, "Firefox/133.0");
    const row = findSession(db, token, daysAfter(1));
    if (row === undefined) throw new Error("session lost");
    touchSession(db, row, "Firefox/134.0", daysAfter(1));
    expect(findSession(db, token, daysAfter(1))?.userAgent).toBe(
      "Firefox/133.0",
    );
  });

  it("lists the sessions that have not expired", () => {
    const db = memoryDb();
    createSession(db, START);
    const recent = createSession(db, daysAfter(5));
    const listed = listSessions(db, daysAfter(SESSION_LIFETIME_DAYS));
    expect(listed.map((row) => row.id)).toEqual([sessionIdOf(recent)]);
  });

  it("ends one session by its id", () => {
    const db = memoryDb();
    const first = createSession(db, START);
    const second = createSession(db, START);
    expect(deleteSessionById(db, sessionIdOf(first))).toBe(true);
    expect(deleteSessionById(db, sessionIdOf(first))).toBe(false);
    expect(isSessionValid(db, first, START)).toBe(false);
    expect(isSessionValid(db, second, START)).toBe(true);
  });

  it("ends every session but the current one", () => {
    const db = memoryDb();
    const current = createSession(db, START);
    const others = [createSession(db, START), createSession(db, START)];
    deleteOtherSessions(db, current);
    expect(isSessionValid(db, current, START)).toBe(true);
    for (const token of others) {
      expect(isSessionValid(db, token, START)).toBe(false);
    }
  });
});
