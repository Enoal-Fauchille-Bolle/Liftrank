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
  /**
   * Sets with a ranking mark of their own whose values this import changed. The mark
   * stays on the set, which may now be another one if the source renumbered its sets.
   */
  readonly marked: readonly MarkedChange[];
}

/** The values of a set an import can change. */
export interface SetValues {
  readonly load: number | null;
  readonly reps: number | null;
  readonly duration: number | null;
}

/** A set with its own mark whose values an import changed. */
export interface MarkedChange {
  readonly startedAt: string;
  /** As the source names it. */
  readonly exercise: string;
  /** Its own mark: false taken out, true put back. */
  readonly counted: boolean;
  readonly before: SetValues;
  readonly after: SetValues;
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
    const marked: MarkedChange[] = [];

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
        if (stored.counted !== null) {
          marked.push({
            startedAt: s.startedAt,
            exercise: s.exercise,
            counted: stored.counted,
            before: {
              load: stored.loadKg,
              reps: stored.reps,
              duration: stored.durationSeconds,
            },
            after: { load: s.load, reps: s.reps, duration: s.duration },
          });
        }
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
      marked,
      unmapped: [...unmapped.values()].sort(
        (a, b) =>
          compareCodePoints(a.source, b.source) ||
          compareCodePoints(a.name, b.name),
      ),
    };
  });
}

/** A stored set with its workout start, its row and its own ranking mark. */
export interface StoredSet {
  readonly id: number;
  readonly startedAt: string;
  /** `sets.counted`: false taken out by hand, true put back, null following its wholes. */
  readonly own: boolean | null;
  readonly set: WorkoutSet;
}

/**
 * The stored sets, oldest session first and in file order within a session, every one
 * of them whatever its marks; only those of `date` when given. A name the exercise names
 * do not map is passed through unchanged, which the ranking reports as an unknown
 * exercise.
 */
export function loadStoredSets(db: Db, date?: IsoDate): StoredSet[] {
  return db
    .select({
      id: t.sets.id,
      startedAt: t.sets.startedAt,
      exercise: t.sets.exercise,
      mapped: t.exerciseNames.exercise,
      warmup: t.sets.warmup,
      loadKg: t.sets.loadKg,
      reps: t.sets.reps,
      rir: t.sets.rir,
      durationSeconds: t.sets.durationSeconds,
      counted: t.sets.counted,
    })
    .from(t.sets)
    .leftJoin(
      t.exerciseNames,
      and(
        eq(t.exerciseNames.source, t.sets.source),
        eq(t.exerciseNames.name, t.sets.exercise),
      ),
    )
    .where(
      date === undefined
        ? undefined
        : sql`substr(${t.sets.startedAt}, 1, 10) = ${date}`,
    )
    .orderBy(asc(t.sets.startedAt), asc(t.sets.position), asc(t.sets.id))
    .all()
    .map((row) => ({
      id: row.id,
      startedAt: row.startedAt,
      own: row.counted,
      set: {
        // `YYYY-MM-DDTHH:MM`: the date is the part before the `T`.
        date: row.startedAt.slice(0, 10),
        exercise: row.mapped ?? row.exercise,
        load: row.loadKg,
        reps: row.reps,
        rir: row.rir,
        duration: row.durationSeconds,
        warmup: row.warmup,
      },
    }));
}

/** Every stored set as the ranking module reads them, marks ignored. */
export function loadSets(db: Db): WorkoutSet[] {
  return loadStoredSets(db).map((s) => s.set);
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
