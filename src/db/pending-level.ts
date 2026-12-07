// A level added by hand at the top of the standards, waiting until every standard row
// has its value. Kept apart from the reference files like the drafts, so loads, merges
// and the ranking never see it; its last value moves it into the saved data.
import { and, eq } from "drizzle-orm";
import type { Db } from "./client.ts";
import * as t from "./schema.ts";
import type { Tx } from "./standard-drafts.ts";

/** One standard or draft row, as the pending level knows it. */
export interface PendingRowId {
  readonly standard: string;
  readonly draft: boolean;
  readonly bodyweight: number;
}

export interface PendingLevel {
  /** The number of levels when it was added: the pending one is `levels + 1`. */
  readonly levels: number;
  readonly percentile: number;
  /** The values typed so far, by `pendingRowKey`. */
  readonly values: ReadonlyMap<string, number>;
  /** Level scales: the rank names of its gap, lowest first. */
  readonly ranks: readonly string[];
}

/** The key of a row in `PendingLevel.values`. */
export const pendingRowKey = (row: PendingRowId) =>
  JSON.stringify([row.standard, row.draft, row.bodyweight]);

/** The pending level, or undefined when none is. */
export function loadPendingLevel(db: Db | Tx): PendingLevel | undefined {
  const level = db.select().from(t.pendingLevel).get();
  if (level === undefined) return undefined;
  const values = new Map(
    db
      .select()
      .from(t.pendingLevelValues)
      .all()
      .map((v): [string, number] => [pendingRowKey(v), v.value]),
  );
  const ranks = db
    .select()
    .from(t.pendingLevelRanks)
    .orderBy(t.pendingLevelRanks.position)
    .all()
    .map((r) => r.name);
  return { levels: level.levels, percentile: level.percentile, values, ranks };
}

/** Writes the pending level in place of the saved one. Call it in a transaction. */
export function writePendingLevel(
  tx: Db | Tx,
  level: {
    readonly levels: number;
    readonly percentile: number;
    readonly values: readonly (PendingRowId & { readonly value: number })[];
    readonly ranks: readonly string[];
  },
): void {
  deletePendingLevel(tx);
  tx.insert(t.pendingLevel)
    .values({ id: 1, levels: level.levels, percentile: level.percentile })
    .run();
  if (level.values.length > 0) {
    tx.insert(t.pendingLevelValues)
      .values([...level.values])
      .run();
  }
  if (level.ranks.length > 0) {
    tx.insert(t.pendingLevelRanks)
      .values(level.ranks.map((name, position) => ({ position, name })))
      .run();
  }
}

export function deletePendingLevel(tx: Db | Tx): void {
  tx.delete(t.pendingLevelValues).run();
  tx.delete(t.pendingLevelRanks).run();
  tx.delete(t.pendingLevel).run();
}

const ofStandard = (standard: string, draft: boolean) =>
  and(
    eq(t.pendingLevelValues.standard, standard),
    eq(t.pendingLevelValues.draft, draft),
  );

/** Carries the values of a renamed standard, or of a draft becoming a standard. */
export function movePendingStandard(
  tx: Db | Tx,
  from: { readonly standard: string; readonly draft: boolean },
  to: { readonly standard: string; readonly draft: boolean },
): void {
  if (from.standard === to.standard && from.draft === to.draft) return;
  tx.delete(t.pendingLevelValues)
    .where(ofStandard(to.standard, to.draft))
    .run();
  tx.update(t.pendingLevelValues)
    .set({ standard: to.standard, draft: to.draft })
    .where(ofStandard(from.standard, from.draft))
    .run();
}

/** Carries the value of a row whose body weight changed. */
export function movePendingRow(
  tx: Db | Tx,
  standard: string,
  draft: boolean,
  from: number,
  to: number,
): void {
  if (from === to) return;
  const at = (bodyweight: number) =>
    and(
      ofStandard(standard, draft),
      eq(t.pendingLevelValues.bodyweight, bodyweight),
    );
  tx.delete(t.pendingLevelValues).where(at(to)).run();
  tx.update(t.pendingLevelValues).set({ bodyweight: to }).where(at(from)).run();
}

/** Forgets the values of a deleted standard, or of one of its rows. */
export function deletePendingValues(
  tx: Db | Tx,
  standard: string,
  draft: boolean,
  bodyweight?: number,
): void {
  tx.delete(t.pendingLevelValues)
    .where(
      bodyweight === undefined
        ? ofStandard(standard, draft)
        : and(
            ofStandard(standard, draft),
            eq(t.pendingLevelValues.bodyweight, bodyweight),
          ),
    )
    .run();
}

/**
 * Drops the pending level when the saved number of levels is no longer the one it was
 * added to, as after a file that brings another number of levels. Returns the number
 * of the level dropped, or undefined.
 */
export function dropStalePendingLevel(tx: Db | Tx): number | undefined {
  const level = tx.select().from(t.pendingLevel).get();
  if (level === undefined) return undefined;
  const anchors = tx.select().from(t.percentileAnchors).all().length;
  if (anchors - 1 === level.levels) return undefined;
  deletePendingLevel(tx);
  return level.levels + 1;
}
