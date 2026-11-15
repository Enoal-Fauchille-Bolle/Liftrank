import { addedLoadToReps, type RankingData } from "../ranking/index.ts";
import type { Db } from "./client.ts";
import { loadReferenceData } from "./reference.ts";
import { loadSets } from "./sets.ts";

/**
 * Everything the ranking module needs, read from the database, with the conversion of
 * added load that ranks a `reps` set holding one.
 *
 * Throws when the reference data is not loaded.
 */
export function loadRankingData(db: Db): RankingData {
  const reference = loadReferenceData(db);
  // Listed one by one: the exercise names are already applied by `loadSets`.
  return {
    exercises: reference.exercises,
    loadRules: reference.loadRules,
    emptyWeights: reference.emptyWeights,
    standards: reference.standards,
    percentileAnchors: reference.percentileAnchors,
    scale: reference.scale,
    bodyweights: reference.bodyweights,
    sets: loadSets(db),
    convertAddedLoad: addedLoadToReps,
  };
}
