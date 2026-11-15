import { asc, eq, sql } from "drizzle-orm";
import type { DatedBodyweight, IsoDate } from "../ranking/index.ts";
import type { Db } from "./client.ts";
import * as t from "./schema.ts";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/** Dated body weights, oldest first, as the ranking reads them. */
export function loadBodyweights(db: Db | Tx): DatedBodyweight[] {
  return db.select().from(t.bodyweights).orderBy(asc(t.bodyweights.date)).all();
}

/** The weight stored before weights had dates, waiting for one. */
export function undatedBodyweight(db: Db | Tx): number | undefined {
  return db.select().from(t.profile).get()?.bodyweight;
}

export interface ReplacedBodyweight {
  readonly date: IsoDate;
  readonly stored: number;
  readonly incoming: number;
}

export interface BodyweightMerge {
  readonly added: readonly DatedBodyweight[];
  /** Dates already holding another weight: the import asks before replacing them. */
  readonly replaced: readonly ReplacedBodyweight[];
  /** Every weight once merged, oldest first. */
  readonly merged: readonly DatedBodyweight[];
}

/** What merging `incoming` into `stored` would change, by date. */
export function planBodyweightMerge(
  stored: readonly DatedBodyweight[],
  incoming: readonly DatedBodyweight[],
): BodyweightMerge {
  const byDate = new Map(stored.map((w) => [w.date, w.bodyweight]));
  const added: DatedBodyweight[] = [];
  const replaced: ReplacedBodyweight[] = [];
  for (const w of incoming) {
    const before = byDate.get(w.date);
    if (before === undefined) added.push(w);
    else if (before !== w.bodyweight) {
      replaced.push({ date: w.date, stored: before, incoming: w.bodyweight });
    }
    byDate.set(w.date, w.bodyweight);
  }
  const merged = [...byDate]
    .map(([date, bodyweight]) => ({ date, bodyweight }))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return { added, replaced, merged };
}

/** Writes `incoming` over the stored weights: a date already stored takes the new weight. */
export function mergeBodyweights(
  db: Db | Tx,
  incoming: readonly DatedBodyweight[],
): void {
  if (incoming.length === 0) return;
  db.insert(t.bodyweights)
    .values([...incoming])
    .onConflictDoUpdate({
      target: t.bodyweights.date,
      set: { bodyweight: sql.raw(`excluded.${t.bodyweights.bodyweight.name}`) },
    })
    .run();
}

/** The weight stored on `date`, if any. */
export function bodyweightOn(db: Db | Tx, date: IsoDate): number | undefined {
  return db
    .select()
    .from(t.bodyweights)
    .where(eq(t.bodyweights.date, date))
    .get()?.bodyweight;
}

/** Adds a weight on a free date; false when the date already holds one. */
export function addBodyweight(db: Db | Tx, weight: DatedBodyweight): boolean {
  const result = db
    .insert(t.bodyweights)
    .values(weight)
    .onConflictDoNothing()
    .run();
  return result.changes === 1;
}

/** Changes the weight of a stored date; false when the date holds none. */
export function editBodyweight(db: Db, weight: DatedBodyweight): boolean {
  const result = db
    .update(t.bodyweights)
    .set({ bodyweight: weight.bodyweight })
    .where(eq(t.bodyweights.date, weight.date))
    .run();
  return result.changes === 1;
}

/** Deletes the weight of `date`, returning it, or undefined when there was none. */
export function deleteBodyweight(db: Db, date: IsoDate): number | undefined {
  return db
    .delete(t.bodyweights)
    .where(eq(t.bodyweights.date, date))
    .returning()
    .get()?.bodyweight;
}

/** What dating the undated weight did. */
export type DatingResult =
  | { readonly kind: "dated"; readonly bodyweight: number }
  | { readonly kind: "none" }
  | { readonly kind: "taken"; readonly stored: number };

/** Gives the undated weight a date: it joins the dated ones and leaves `profile`. */
export function dateUndatedBodyweight(db: Db, date: IsoDate): DatingResult {
  return db.transaction((tx) => {
    const bodyweight = undatedBodyweight(tx);
    if (bodyweight === undefined) return { kind: "none" };
    const stored = bodyweightOn(tx, date);
    if (stored !== undefined) return { kind: "taken", stored };
    addBodyweight(tx, { date, bodyweight });
    tx.delete(t.profile).run();
    return { kind: "dated", bodyweight };
  });
}
