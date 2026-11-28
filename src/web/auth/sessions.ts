import { createHash, randomBytes } from "node:crypto";
import { eq, gt, lte, ne } from "drizzle-orm";
import type { Db } from "../../db/client.ts";
import { session } from "../../db/schema.ts";

/** Fixed lifetime of a login, counted from the moment it is created. */
export const SESSION_LIFETIME_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;
const TOKEN_BYTES = 32;

/** UTC `YYYY-MM-DDTHH:MM:SSZ`, which sorts like the time it stands for. */
const utc = (date: Date) => date.toISOString().replace(/\.\d{3}Z$/, "Z");

// The database holds the hash only, so a leaked file contains no usable session.
const idOf = (token: string) =>
  createHash("sha256").update(token).digest("hex");

/** Longest User-Agent kept, in characters: the visitor chooses that text. */
export const USER_AGENT_MAX = 512;
/** The last use is saved at most this often, so a page view rarely writes. */
export const LAST_SEEN_STEP_MS = 60 * 1000;

const cut = (userAgent: string) =>
  Array.from(userAgent).slice(0, USER_AGENT_MAX).join("");

/** One login, as the settings page lists it. */
export interface SessionRow {
  /** The hash of the token: it names the login without being able to log in. */
  readonly id: string;
  readonly createdAt: string;
  readonly expiresAt: string;
  /** Null for a login made before it was recorded, until its next request. */
  readonly userAgent: string | null;
  readonly lastSeenAt: string | null;
}

/** The id a token is stored under, to tell the current login apart in a list. */
export const sessionIdOf = idOf;

/** Starts a session and returns the token for the cookie. */
export function createSession(
  db: Db,
  now: Date = new Date(),
  userAgent = "",
): string {
  const token = randomBytes(TOKEN_BYTES).toString("base64url");
  db.insert(session)
    .values({
      id: idOf(token),
      createdAt: utc(now),
      expiresAt: utc(new Date(now.getTime() + SESSION_LIFETIME_DAYS * DAY_MS)),
      userAgent: cut(userAgent),
      lastSeenAt: utc(now),
    })
    .run();
  return token;
}

/** The session the token belongs to, unless it has expired. */
export function findSession(
  db: Db,
  token: string,
  now: Date = new Date(),
): SessionRow | undefined {
  const row = db
    .select()
    .from(session)
    .where(eq(session.id, idOf(token)))
    .get();
  return row !== undefined && row.expiresAt > utc(now) ? row : undefined;
}

/** True when the token belongs to a session that has not expired. */
export function isSessionValid(
  db: Db,
  token: string,
  now: Date = new Date(),
): boolean {
  return findSession(db, token, now) !== undefined;
}

/**
 * Saves the last use of a session, at most once a minute, and the User-Agent of a login
 * made before it was recorded.
 */
export function touchSession(
  db: Db,
  row: SessionRow,
  userAgent: string,
  now: Date = new Date(),
): void {
  const stale =
    row.lastSeenAt === null ||
    Date.parse(row.lastSeenAt) + LAST_SEEN_STEP_MS <= now.getTime();
  if (!stale && row.userAgent !== null) return;
  db.update(session)
    .set({
      lastSeenAt: stale ? utc(now) : row.lastSeenAt,
      userAgent: row.userAgent ?? cut(userAgent),
    })
    .where(eq(session.id, row.id))
    .run();
}

/** Every session that has not expired, in no particular order. */
export function listSessions(db: Db, now: Date = new Date()): SessionRow[] {
  return db
    .select()
    .from(session)
    .where(gt(session.expiresAt, utc(now)))
    .all();
}

export function deleteSession(db: Db, token: string): void {
  db.delete(session)
    .where(eq(session.id, idOf(token)))
    .run();
}

/** Ends the session stored under this id; false when there is none. */
export function deleteSessionById(db: Db, id: string): boolean {
  return db.delete(session).where(eq(session.id, id)).run().changes > 0;
}

/** Ends every login but the one of this token. */
export function deleteOtherSessions(db: Db, token: string): void {
  db.delete(session)
    .where(ne(session.id, idOf(token)))
    .run();
}

/** Ends every login, such as after a password reset. */
export function deleteAllSessions(db: Db): void {
  db.delete(session).run();
}

/** Removes sessions whose time is up. */
export function deleteExpiredSessions(db: Db, now: Date = new Date()): void {
  db.delete(session)
    .where(lte(session.expiresAt, utc(now)))
    .run();
}
