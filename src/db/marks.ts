import { and, eq, inArray, sql } from "drizzle-orm";
import type { Db } from "./client.ts";
import * as t from "./schema.ts";

/** The wholes that can be taken out of the ranking, beside single sets. */
export type WholeKind = (typeof t.MARK_KINDS)[number];

/** Every stored mark above the sets. */
export interface Marks {
  /** Starts of the workouts taken out, `YYYY-MM-DDTHH:MM`. */
  readonly workouts: ReadonlySet<string>;
  /** Catalog name of an exercise and whether it counts: false taken out, true put back. */
  readonly exercises: ReadonlyMap<string, boolean>;
  /** Muscles taken out. */
  readonly muscles: ReadonlySet<string>;
}

export const NO_MARKS: Marks = {
  workouts: new Set(),
  exercises: new Map(),
  muscles: new Set(),
};

/** What decides that a set counts or not, for the label beside it. */
export type MarkSource =
  | { readonly by: "set" }
  | { readonly by: "workout"; readonly startedAt: string }
  | { readonly by: "exercise" }
  | { readonly by: "muscle"; readonly muscle: string };

/** A mark that applies to a set: it is taken out, or put back under a whole taken out. */
export interface SetMark {
  readonly counted: boolean;
  readonly source: MarkSource;
}

/** Where a set sits, for the marks above it. */
export interface MarkedPlace {
  /** Its own mark, `sets.counted`. */
  readonly own: boolean | null;
  readonly startedAt: string;
  /** Catalog name, after the exercise names. */
  readonly exercise: string;
  /** `undefined` when the catalog does not know the exercise. */
  readonly muscle: string | undefined;
}

/** The mark above a set, ignoring its own: the first whole that decides, outermost last. */
function inherited(place: MarkedPlace, marks: Marks): SetMark | undefined {
  if (marks.workouts.has(place.startedAt)) {
    return {
      counted: false,
      source: { by: "workout", startedAt: place.startedAt },
    };
  }
  const exercise = marks.exercises.get(place.exercise);
  if (exercise === false) {
    return { counted: false, source: { by: "exercise" } };
  }
  const { muscle } = place;
  if (muscle === undefined || !marks.muscles.has(muscle)) return undefined;
  // Put back counts only under a muscle taken out; otherwise it changes nothing.
  return exercise === true
    ? { counted: true, source: { by: "exercise" } }
    : { counted: false, source: { by: "muscle", muscle } };
}

/**
 * The mark that applies to a set, first match wins: its own mark, its workout taken out,
 * its exercise's own mark, its muscle taken out. `undefined` when the set simply counts.
 * A put-back that overrides nothing is not reported.
 */
export function markOf(place: MarkedPlace, marks: Marks): SetMark | undefined {
  const above = inherited(place, marks);
  if (place.own === false) return { counted: false, source: { by: "set" } };
  if (place.own === true && above?.counted === false) {
    return { counted: true, source: { by: "set" } };
  }
  return above;
}

/** Whether a set counts towards the ranking once every mark is applied. */
export const counts = (mark: SetMark | undefined) => mark?.counted !== false;

export function loadMarks(db: Db): Marks {
  const rows = db.select().from(t.rankingMarks).all();
  return {
    workouts: new Set(
      rows.filter((r) => r.kind === "workout").map((r) => r.name),
    ),
    exercises: new Map(
      rows.filter((r) => r.kind === "exercise").map((r) => [r.name, r.counted]),
    ),
    muscles: new Set(
      rows.filter((r) => r.kind === "muscle").map((r) => r.name),
    ),
  };
}

/** One mark to store; `counted: null` removes it, so the thing follows what is above. */
export type MarkChange =
  | {
      readonly kind: "set";
      readonly id: number;
      readonly counted: boolean | null;
    }
  | {
      readonly kind: WholeKind;
      readonly name: string;
      readonly counted: boolean | null;
    };

// The catalog name of a stored set, as `loadSets` maps it.
const mappedName = sql`coalesce((select ${t.exerciseNames.exercise} from ${t.exerciseNames} where ${t.exerciseNames.source} = ${t.sets.source} and ${t.exerciseNames.name} = ${t.sets.exercise}), ${t.sets.exercise})`;

/**
 * Stores the changes, all or nothing, wholes before sets. Switching a whole clears the
 * put-backs below it, so taking it out again takes out everything in it; a set or an
 * exercise taken out on its own stays out.
 */
export function saveMarks(db: Db, changes: readonly MarkChange[]): void {
  const ordered = [
    ...changes.filter((c) => c.kind !== "set"),
    ...changes.filter((c) => c.kind === "set"),
  ];
  db.transaction((tx) => {
    for (const change of ordered) {
      if (change.kind === "set") {
        tx.update(t.sets)
          .set({ counted: change.counted })
          .where(eq(t.sets.id, change.id))
          .run();
        continue;
      }
      const { kind, name, counted } = change;
      if (counted === null) {
        tx.delete(t.rankingMarks)
          .where(
            and(eq(t.rankingMarks.kind, kind), eq(t.rankingMarks.name, name)),
          )
          .run();
      } else {
        tx.insert(t.rankingMarks)
          .values({ kind, name, counted })
          .onConflictDoUpdate({
            target: [t.rankingMarks.kind, t.rankingMarks.name],
            set: { counted },
          })
          .run();
      }
      const putBack = eq(t.sets.counted, true);
      if (kind === "workout") {
        tx.update(t.sets)
          .set({ counted: null })
          .where(and(putBack, eq(t.sets.startedAt, name)))
          .run();
      } else if (kind === "exercise") {
        tx.update(t.sets)
          .set({ counted: null })
          .where(and(putBack, sql`${mappedName} = ${name}`))
          .run();
      } else {
        const names = tx
          .select({ name: t.exercises.name })
          .from(t.exercises)
          .where(eq(t.exercises.muscle, name))
          .all()
          .map((e) => e.name);
        if (names.length === 0) continue;
        tx.delete(t.rankingMarks)
          .where(
            and(
              eq(t.rankingMarks.kind, "exercise"),
              eq(t.rankingMarks.counted, true),
              inArray(t.rankingMarks.name, names),
            ),
          )
          .run();
        tx.update(t.sets)
          .set({ counted: null })
          .where(and(putBack, inArray(mappedName, names)))
          .run();
      }
    }
  });
}
