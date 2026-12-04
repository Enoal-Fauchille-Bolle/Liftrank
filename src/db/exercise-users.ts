import { and, count, eq, sql } from "drizzle-orm";
import type { LoadRule } from "../ranking/index.ts";
import type { ExerciseName, ReferenceParts } from "../reference/types.ts";
import type { Db } from "./client.ts";
import * as t from "./schema.ts";

/** Everything that names a catalog exercise, so renaming carries to it. */
export interface ExerciseUsers {
  /** The exercise names that point to it. */
  readonly names: readonly ExerciseName[];
  /** The load rules of it, each with its position in the file. */
  readonly loadRules: readonly (LoadRule & { readonly at: number })[];
  /** Whether it is taken out of the ranking or put back by a mark. */
  readonly marked: boolean;
  /** Sets that write its catalog name, with no exercise name for it, by source. */
  readonly directSets: readonly { source: string; count: number }[];
  /** Sets reaching it through one of `names`. */
  readonly mappedSets: number;
}

/** The users of exercise `name` in the saved data and the sets. */
export function exerciseUsers(
  db: Db,
  parts: ReferenceParts,
  name: string,
): ExerciseUsers {
  const directSets = db
    .select({ source: t.sets.source, count: count() })
    .from(t.sets)
    .where(
      and(
        eq(t.sets.exercise, name),
        sql`not exists (select 1 from ${t.exerciseNames} where ${t.exerciseNames.source} = ${t.sets.source} and ${t.exerciseNames.name} = ${t.sets.exercise})`,
      ),
    )
    .groupBy(t.sets.source)
    .orderBy(t.sets.source)
    .all();
  const mapped = db
    .select({ count: count() })
    .from(t.sets)
    .innerJoin(
      t.exerciseNames,
      and(
        eq(t.exerciseNames.source, t.sets.source),
        eq(t.exerciseNames.name, t.sets.exercise),
      ),
    )
    .where(eq(t.exerciseNames.exercise, name))
    .get();
  const mark = db
    .select({ count: count() })
    .from(t.rankingMarks)
    .where(
      and(eq(t.rankingMarks.kind, "exercise"), eq(t.rankingMarks.name, name)),
    )
    .get();
  return {
    names: (parts.exerciseNames ?? []).filter((n) => n.exercise === name),
    loadRules: (parts.loadRules ?? []).flatMap((r, at) =>
      r.exercise === name ? [{ ...r, at }] : [],
    ),
    marked: (mark?.count ?? 0) > 0,
    directSets,
    mappedSets: mapped?.count ?? 0,
  };
}

/** Whether anything names the exercise. */
export function isUsed(users: ExerciseUsers): boolean {
  return (
    users.names.length > 0 ||
    users.loadRules.length > 0 ||
    users.marked ||
    users.directSets.length > 0 ||
    users.mappedSets > 0
  );
}

/**
 * The data a rename of exercise `from` to `to` changes besides the catalog: the exercise
 * names and load rules pointing to it, plus one exercise name per source whose sets write
 * `from` directly, so those sets keep reaching it. `undefined` for a file left as it is.
 */
export function renamedUsers(
  parts: ReferenceParts,
  users: ExerciseUsers,
  from: string,
  to: string,
): Pick<ReferenceParts, "exerciseNames" | "loadRules"> {
  const names = users.names.length > 0 || users.directSets.length > 0;
  return {
    ...(names
      ? {
          exerciseNames: [
            ...(parts.exerciseNames ?? []).map((n) =>
              n.exercise === from ? { ...n, exercise: to } : n,
            ),
            ...users.directSets.map(({ source }) => ({
              source,
              name: from,
              exercise: to,
            })),
          ],
        }
      : {}),
    ...(users.loadRules.length > 0
      ? {
          loadRules: (parts.loadRules ?? []).map((r) =>
            r.exercise === from ? { ...r, exercise: to } : r,
          ),
        }
      : {}),
  };
}
