// Standards typed by hand that have fewer than two body weights yet: kept apart from
// the reference files, so loads, merges and the ranking never see them.
import { asc, eq, sql } from "drizzle-orm";
import type { StandardRow } from "../ranking/index.ts";
import type { Db } from "./client.ts";
import * as t from "./schema.ts";

export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/** The drafts in the order they were created, each with its rows by body weight. */
export function loadStandardDrafts(db: Db | Tx): Map<string, StandardRow[]> {
  const drafts = new Map<
    string,
    { bodyweight: number; thresholds: number[] }[]
  >();
  const keys = db
    .select()
    .from(t.standardDrafts)
    .orderBy(sql`rowid`)
    .all();
  for (const { key } of keys) drafts.set(key, []);
  const rows = db
    .select()
    .from(t.standardDraftThresholds)
    .orderBy(
      asc(t.standardDraftThresholds.standard),
      asc(t.standardDraftThresholds.bodyweight),
      asc(t.standardDraftThresholds.level),
    )
    .all();
  for (const row of rows) {
    const list = drafts.get(row.standard);
    const last = list?.at(-1);
    if (last?.bodyweight === row.bodyweight) {
      last.thresholds.push(row.value);
    } else {
      list?.push({ bodyweight: row.bodyweight, thresholds: [row.value] });
    }
  }
  return drafts;
}

/**
 * Writes the draft `key` with `rows`, in place of the draft `original` if given. Call it
 * inside a transaction.
 */
export function writeStandardDraft(
  tx: Db | Tx,
  key: string,
  rows: readonly StandardRow[],
  original?: string,
): void {
  if (original !== undefined) deleteStandardDraft(tx, original);
  deleteStandardDraft(tx, key);
  tx.insert(t.standardDrafts).values({ key }).run();
  const values = rows.flatMap((row) =>
    row.thresholds.map((value, i) => ({
      standard: key,
      bodyweight: row.bodyweight,
      level: i + 1,
      value,
    })),
  );
  if (values.length > 0) {
    tx.insert(t.standardDraftThresholds).values(values).run();
  }
}

/** `writeStandardDraft` in a transaction of its own. */
export function saveStandardDraft(
  db: Db,
  key: string,
  rows: readonly StandardRow[],
  original?: string,
): void {
  db.transaction((tx) => {
    writeStandardDraft(tx, key, rows, original);
  });
}

/** Removes the draft `key` and its rows. */
export function deleteStandardDraft(db: Db | Tx, key: string): void {
  db.delete(t.standardDrafts).where(eq(t.standardDrafts.key, key)).run();
}
