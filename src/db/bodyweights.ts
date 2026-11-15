import { asc, sql } from "drizzle-orm";
import type { DatedBodyweight, IsoDate } from "../ranking/index.ts";
import type { Db } from "./client.ts";
import * as t from "./schema.ts";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/** Dated body weights, oldest first, as the ranking reads them. */
export function loadBodyweights(db: Db | Tx): DatedBodyweight[] {
  return db.select().from(t.bodyweights).orderBy(asc(t.bodyweights.date)).all();
}

/** The weight stored before weights had dates, waiting for one. */
export function undatedBodyweight(db: Db): number | undefined {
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
