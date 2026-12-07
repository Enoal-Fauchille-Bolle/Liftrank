import { and, count, eq, sql } from "drizzle-orm";
import type { Db } from "./client.ts";
import * as t from "./schema.ts";

/** A name the sets of a source write that leads to no exercise. */
export interface UnlinkedName {
  readonly source: string;
  readonly name: string;
  readonly sets: number;
}

/**
 * The names stored sets write with no exercise name for them and no catalog exercise of
 * that name: the ranking reports their sets as unknown exercises.
 */
export function unlinkedNames(db: Db): UnlinkedName[] {
  return db
    .select({ source: t.sets.source, name: t.sets.exercise, sets: count() })
    .from(t.sets)
    .where(
      and(
        sql`not exists (select 1 from ${t.exerciseNames} where ${t.exerciseNames.source} = ${t.sets.source} and ${t.exerciseNames.name} = ${t.sets.exercise})`,
        sql`not exists (select 1 from ${t.exercises} where ${t.exercises.name} = ${t.sets.exercise})`,
      ),
    )
    .groupBy(t.sets.source, t.sets.exercise)
    .all();
}

/** The sources of the stored sets, which the names form offers. */
export function setSources(db: Db): string[] {
  return db
    .selectDistinct({ source: t.sets.source })
    .from(t.sets)
    .all()
    .map((r) => r.source);
}

/** How many stored sets source `source` writes as `name`. */
export function nameSetCount(db: Db, source: string, name: string): number {
  return (
    db
      .select({ count: count() })
      .from(t.sets)
      .where(and(eq(t.sets.source, source), eq(t.sets.exercise, name)))
      .get()?.count ?? 0
  );
}
