import type {
  Exercise,
  LoadRule,
  RankingData,
  UnrankedReason,
  WorkoutSet,
} from "./types.ts";

export type Outcome =
  { readonly value: number } | { readonly reason: UnrankedReason };

/** Epley estimate; an unknown RIR counts as 0, a lower bound. */
export function estimateOneRepMax(
  load: number,
  reps: number,
  rir: number | null,
): number {
  return load * (1 + (reps + (rir ?? 0)) / 30);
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
    "loadRules" | "emptyWeights" | "bodyweight" | "convertAddedLoad"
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
    const estimatedMax = set.reps + (set.rir ?? 0);
    if (data.convertAddedLoad !== undefined) {
      return {
        value: data.convertAddedLoad({
          bodyweight: data.bodyweight,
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
