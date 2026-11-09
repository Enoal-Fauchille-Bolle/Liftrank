import { createHash, randomBytes } from "node:crypto";
import { eq, lte } from "drizzle-orm";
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

/** Starts a session and returns the token for the cookie. */
export function createSession(db: Db, now: Date = new Date()): string {
  const token = randomBytes(TOKEN_BYTES).toString("base64url");
  db.insert(session)
    .values({
      id: idOf(token),
      createdAt: utc(now),
      expiresAt: utc(new Date(now.getTime() + SESSION_LIFETIME_DAYS * DAY_MS)),
    })
    .run();
  return token;
}

/** True when the token belongs to a session that has not expired. */
export function isSessionValid(
  db: Db,
  token: string,
  now: Date = new Date(),
): boolean {
  const row = db
    .select({ expiresAt: session.expiresAt })
    .from(session)
    .where(eq(session.id, idOf(token)))
    .get();
  return row !== undefined && row.expiresAt > utc(now);
}

export function deleteSession(db: Db, token: string): void {
  db.delete(session)
    .where(eq(session.id, idOf(token)))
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
