import { addedLoadToReps, type RankingData } from "../ranking/index.ts";
import type { Db } from "./client.ts";
import {
  counts,
  loadMarks,
  markOf,
  type Marks,
  type SetMark,
} from "./marks.ts";
import { loadReferenceData } from "./reference.ts";
import { loadStoredSets, type StoredSet } from "./sets.ts";

/** A stored set and the mark that applies to it, if any. */
export interface MarkedSet extends StoredSet {
  readonly mark: SetMark | undefined;
}

/** The ranking with the marks applied, and the one it would give with every set. */
export interface RankingViews {
  /** Sets taken out are left out, as if they had never been logged. */
  readonly counted: RankingData;
  /** Every set; the same object as `counted` when no mark takes a set out. */
  readonly all: RankingData;
  readonly marks: Marks;
  /** Every stored set with its mark, in the order of `all.sets`. */
  readonly sets: readonly MarkedSet[];
}

/**
 * Everything the ranking module needs, read from the database, with the conversion of
 * added load that ranks a `reps` set holding one, twice: with the marks applied, and with
 * every set. The ranking itself never sees a mark.
 *
 * Throws when the reference data is not loaded.
 */
export function loadRankingViews(db: Db): RankingViews {
  const reference = loadReferenceData(db);
  const marks = loadMarks(db);
  const sets = loadStoredSets(db).map((s): MarkedSet => ({
    ...s,
    mark: markOf(
      {
        own: s.own,
        startedAt: s.startedAt,
        exercise: s.set.exercise,
        muscle: reference.exercises.get(s.set.exercise)?.muscle,
      },
      marks,
    ),
  }));
  // Listed one by one: the exercise names are already applied by `loadStoredSets`.
  const all: RankingData = {
    exercises: reference.exercises,
    loadRules: reference.loadRules,
    emptyWeights: reference.emptyWeights,
    standards: reference.standards,
    percentileAnchors: reference.percentileAnchors,
    scale: reference.scale,
    bodyweights: reference.bodyweights,
    sets: sets.map((s) => s.set),
    convertAddedLoad: addedLoadToReps,
  };
  const kept = sets.filter((s) => counts(s.mark));
  const counted =
    kept.length === sets.length
      ? all
      : { ...all, sets: kept.map((s) => s.set) };
  return { counted, all, marks, sets };
}

/** The ranking data with the marks applied. Throws when the reference data is not loaded. */
export function loadRankingData(db: Db): RankingData {
  return loadRankingViews(db).counted;
}
