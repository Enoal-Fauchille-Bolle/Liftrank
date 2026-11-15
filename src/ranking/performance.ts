import { bodyweightAt } from "./bodyweight.ts";
import type {
  Exercise,
  LoadRule,
  RankingData,
  UnrankedReason,
  WorkoutSet,
} from "./types.ts";

export type Outcome =
  { readonly value: number } | { readonly reason: UnrankedReason };

/** Highest RIR that counts: RPE 6, the lowest of Hevy, means "4 or more". */
export const MAX_RIR = 4;

/** RIR as the ranking counts it: unknown is 0 and above `MAX_RIR` is `MAX_RIR`, both lower bounds. */
const countedRir = (rir: number | null): number =>
  rir === null ? 0 : Math.min(rir, MAX_RIR);

/** Epley estimate, with the RIR as the ranking counts it. */
export function estimateOneRepMax(
  load: number,
  reps: number,
  rir: number | null,
): number {
  return load * (1 + (reps + countedRir(rir)) / 30);
}

/** Total load comparable with the standards, following the first rule that covers the set's date. */
export function comparableLoad(
  set: WorkoutSet,
  rules: readonly LoadRule[],
  emptyWeights: ReadonlyMap<string, number>,
): Outcome {
  const rule = rules.find(
    (r) =>
      r.exercise === set.exercise &&
      r.from <= set.date &&
      (r.until === null || set.date <= r.until),
  );
  if (rule?.entry.kind === "not_comparable") {
    return {
      reason: { code: "load_not_comparable", comment: rule.entry.comment },
    };
  }
  if (rule?.entry.kind === "add_empty_weight") {
    const emptyWeight = emptyWeights.get(rule.entry.equipment);
    if (emptyWeight === undefined) {
      return {
        reason: {
          code: "unknown_empty_weight",
          equipment: rule.entry.equipment,
        },
      };
    }
    return { value: (set.load ?? 0) + emptyWeight };
  }
  if (set.load === null) {
    return { reason: { code: "load_missing" } };
  }
  return { value: set.load };
}

/** Performance of one set in the exercise's measure, comparable with its thresholds. */
export function performance(
  set: WorkoutSet,
  exercise: Exercise,
  data: Pick<
    RankingData,
    "loadRules" | "emptyWeights" | "bodyweights" | "convertAddedLoad"
  >,
): Outcome {
  const measure = exercise.measure ?? "1rm";
  if (measure === "time") {
    if (set.duration === null || set.duration === 0) {
      return { reason: { code: "duration_missing" } };
    }
    return { value: set.duration };
  }
  if (set.reps === null || set.reps === 0) {
    return { reason: { code: "reps_missing" } };
  }
  if (measure === "reps") {
    // A missing load means no added load, never an unranked set.
    const added = comparableLoad(
      { ...set, load: set.load ?? 0 },
      data.loadRules,
      data.emptyWeights,
    );
    if ("reason" in added) {
      return added;
    }
    // The body weight of the set's own day, even when the conversion does not run.
    const bodyweight = bodyweightAt(data.bodyweights, set.date);
    if (bodyweight === undefined) {
      return { reason: { code: "bodyweight_unknown_on_set_date" } };
    }
    const estimatedMax = set.reps + countedRir(set.rir);
    if (data.convertAddedLoad !== undefined) {
      return {
        value: data.convertAddedLoad({
          bodyweight,
          addedLoad: added.value,
          estimatedMax,
        }),
      };
    }
    return added.value === 0
      ? { value: estimatedMax }
      : { reason: { code: "added_load_unsupported" } };
  }
  const load = comparableLoad(set, data.loadRules, data.emptyWeights);
  if ("reason" in load) {
    return load;
  }
  return { value: estimateOneRepMax(load.value, set.reps, set.rir) };
}
