import { and, asc, eq, sql } from "drizzle-orm";
import {
  compareCodePoints,
  type IsoDate,
  type WorkoutSet,
} from "../ranking/index.ts";
import type { ImportedSet } from "../import/types.ts";
import type { Db } from "./client.ts";
import * as t from "./schema.ts";

/** What an import did, so nothing changes silently. */
export interface ImportReport {
  readonly added: number;
  /** Sets already stored whose values differed: the newest import wins. */
  readonly updated: number;
  /** Sets already stored with the same values. */
  readonly unchanged: number;
  /**
   * Names in this import that the exercise names do not map and the catalog does not
   * contain, so they stay out of the ranking until someone maps them. Sorted.
   */
  readonly unmapped: readonly { source: string; name: string }[];
}

/**
 * Stores the sets, all or nothing. A set is identified by its source, session start,
 * exercise and set number, so an export that overlaps an earlier one adds only what is new.
 */
export function importSets(
  db: Db,
  imported: readonly ImportedSet[],
): ImportReport {
  return db.transaction((tx) => {
    let added = 0;
    let updated = 0;
    let unchanged = 0;

    for (const s of imported) {
      const values = {
        position: s.position,
        warmup: s.warmup,
        loadKg: s.load,
        reps: s.reps,
        rir: s.rir,
        durationSeconds: s.duration,
      };
      const identity = {
        source: s.source,
        startedAt: s.startedAt,
        exercise: s.exercise,
        setNumber: s.setNumber,
      };
      const stored = tx
        .select()
        .from(t.sets)
        .where(
          and(
            eq(t.sets.source, s.source),
            eq(t.sets.startedAt, s.startedAt),
            eq(t.sets.exercise, s.exercise),
            eq(t.sets.setNumber, s.setNumber),
          ),
        )
        .get();
      if (stored === undefined) {
        tx.insert(t.sets)
          .values({ ...identity, ...values })
          .run();
        added += 1;
      } else if (
        stored.warmup === values.warmup &&
        stored.loadKg === values.loadKg &&
        stored.reps === values.reps &&
        stored.rir === values.rir &&
        stored.durationSeconds === values.durationSeconds
      ) {
        // Same set. Its position may differ between exports and is not a change.
        unchanged += 1;
      } else {
        tx.update(t.sets).set(values).where(eq(t.sets.id, stored.id)).run();
        updated += 1;
      }
    }

    const mapped = new Set(
      tx
        .select()
        .from(t.exerciseNames)
        .all()
        .map((n) => `${n.source}\u0000${n.name}`),
    );
    const catalog = new Set(
      tx
        .select({ name: t.exercises.name })
        .from(t.exercises)
        .all()
        .map((e) => e.name),
    );
    const unmapped = new Map<string, { source: string; name: string }>();
    for (const { source, exercise } of imported) {
      if (!mapped.has(`${source}\u0000${exercise}`) && !catalog.has(exercise)) {
        unmapped.set(`${source}\u0000${exercise}`, { source, name: exercise });
      }
    }

    return {
      added,
      updated,
      unchanged,
      unmapped: [...unmapped.values()].sort(
        (a, b) =>
          compareCodePoints(a.source, b.source) ||
          compareCodePoints(a.name, b.name),
      ),
    };
  });
}

/**
 * The stored sets as the ranking module reads them, oldest session first and in file
 * order within a session. A name the exercise names do not map is passed through
 * unchanged, which the ranking reports as an unknown exercise.
 */
export function loadSets(db: Db): WorkoutSet[] {
  return db
    .select({
      startedAt: t.sets.startedAt,
      exercise: t.sets.exercise,
      mapped: t.exerciseNames.exercise,
      warmup: t.sets.warmup,
      loadKg: t.sets.loadKg,
      reps: t.sets.reps,
      rir: t.sets.rir,
      durationSeconds: t.sets.durationSeconds,
    })
    .from(t.sets)
    .leftJoin(
      t.exerciseNames,
      and(
        eq(t.exerciseNames.source, t.sets.source),
        eq(t.exerciseNames.name, t.sets.exercise),
      ),
    )
    .orderBy(asc(t.sets.startedAt), asc(t.sets.position), asc(t.sets.id))
    .all()
    .map((row) => ({
      // `YYYY-MM-DDTHH:MM`: the date is the part before the `T`.
      date: row.startedAt.slice(0, 10),
      exercise: row.mapped ?? row.exercise,
      load: row.loadKg,
      reps: row.reps,
      rir: row.rir,
      duration: row.durationSeconds,
      warmup: row.warmup,
    }));
}

/**
 * The start of each workout, `YYYY-MM-DDTHH:MM`, grouped by day, oldest first. The
 * ranking counts a day as one session; the pages still tell its workouts apart.
 */
export function loadWorkoutStarts(db: Db): Map<IsoDate, string[]> {
  const starts = new Map<IsoDate, string[]>();
  for (const { startedAt } of db
    .selectDistinct({ startedAt: t.sets.startedAt })
    .from(t.sets)
    .orderBy(asc(t.sets.startedAt))
    .all()) {
    const day = startedAt.slice(0, 10);
    starts.set(day, [...(starts.get(day) ?? []), startedAt]);
  }
  return starts;
}

/** A set as `loadSets` gives it, with the start of its workout. */
export interface TimedSet {
  readonly startedAt: string;
  readonly set: WorkoutSet;
}

/** The sets of one day, by workout start, then in file order, names mapped as in `loadSets`. */
export function loadDaySets(db: Db, date: IsoDate): TimedSet[] {
  return db
    .select({
      startedAt: t.sets.startedAt,
      exercise: t.sets.exercise,
      mapped: t.exerciseNames.exercise,
      warmup: t.sets.warmup,
      loadKg: t.sets.loadKg,
      reps: t.sets.reps,
      rir: t.sets.rir,
      durationSeconds: t.sets.durationSeconds,
    })
    .from(t.sets)
    .leftJoin(
      t.exerciseNames,
      and(
        eq(t.exerciseNames.source, t.sets.source),
        eq(t.exerciseNames.name, t.sets.exercise),
      ),
    )
    .where(sql`substr(${t.sets.startedAt}, 1, 10) = ${date}`)
    .orderBy(asc(t.sets.startedAt), asc(t.sets.position), asc(t.sets.id))
    .all()
    .map((row) => ({
      startedAt: row.startedAt,
      set: {
        date,
        exercise: row.mapped ?? row.exercise,
        load: row.loadKg,
        reps: row.reps,
        rir: row.rir,
        duration: row.durationSeconds,
        warmup: row.warmup,
      },
    }));
}

/** The days holding at least one set, oldest first. */
export function sessionDates(db: Db): IsoDate[] {
  const day = sql<string>`substr(${t.sets.startedAt}, 1, 10)`;
  return db
    .selectDistinct({ day })
    .from(t.sets)
    .orderBy(asc(day))
    .all()
    .map((r) => r.day);
}
