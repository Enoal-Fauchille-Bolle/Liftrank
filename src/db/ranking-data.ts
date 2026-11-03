import type { RankingData } from "../ranking/index.ts";
import type { Db } from "./client.ts";
import { loadReferenceData } from "./reference.ts";
import { loadSets } from "./sets.ts";

/**
 * Everything the ranking module needs, read from the database. The conversion of added
 * load is left out: the instance does not provide one yet, so a `reps` set with added
 * load stays unranked and says why.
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
    bodyweight: reference.bodyweight,
    sets: loadSets(db),
  };
}
