import { bodyweightAt } from "./bodyweight.ts";
import { compareCodePoints } from "./compare.ts";
import { addDays } from "./dates.ts";
import { performance } from "./performance.ts";
import { locate, thresholdsAt } from "./position.ts";
import { rankLabel } from "./scale.ts";
import { mean } from "./sum.ts";
import type {
  Exercise,
  IsoDate,
  MuscleRank,
  OverallRank,
  Position,
  RankedExercise,
  RankingData,
  RankingSnapshot,
  UnrankedExercise,
  UnrankedReason,
} from "./types.ts";

/** Days of training that count towards a rank, ending at the reference date. */
export const WINDOW_DAYS = 28;

interface Best {
  readonly value: number;
  readonly date: IsoDate;
}

interface Candidate {
  readonly value: number | null;
  readonly date: IsoDate;
}

function required<T>(map: ReadonlyMap<string, T>, key: string): T {
  const value = map.get(key);
  if (value === undefined) {
    throw new RangeError(`Missing entry: ${key}`);
  }
  return value;
}

function exerciseOf(data: RankingData, name: string): Exercise {
  return required(data.exercises, name);
}

function byMuscleThenName(data: RankingData) {
  return (a: string, b: string): number =>
    compareCodePoints(exerciseOf(data, a).muscle, exerciseOf(data, b).muscle) ||
    compareCodePoints(a, b);
}

function missingStandardReason(exercise: Exercise): UnrankedReason {
  const uncertain = ["to_confirm", "to_verify", "close"].includes(
    exercise.mapping,
  );
  return uncertain
    ? { code: "mapping_uncertain", mapping: exercise.mapping }
    : { code: "no_standard" };
}

export interface RankOptions {
  /**
   * Date whose body weight sets the thresholds, the reference date by default. The
   * current ranks pass a later date, so a weight entered since the last session counts.
   */
  readonly bodyweightDate?: IsoDate;
}

/** Ranks from the sets recorded up to the reference date, whatever the calculation date. */
export function rankAt(
  data: RankingData,
  referenceDate: IsoDate,
  options: RankOptions = {},
): RankingSnapshot {
  const bodyweight = bodyweightAt(
    data.bodyweights,
    options.bodyweightDate ?? referenceDate,
  );
  const windowStart = addDays(referenceDate, -(WINDOW_DAYS - 1));
  const best = new Map<string, Best>();
  const unranked = new Map<string, Candidate>();
  const excluded = new Map<string, UnrankedReason>();
  const unknown = new Set<string>();

  for (const set of data.sets) {
    if (set.date > referenceDate) {
      continue;
    }
    const exercise = data.exercises.get(set.exercise);
    if (exercise === undefined) {
      unknown.add(set.exercise);
      continue;
    }
    if (set.warmup || exercise.measure === null) {
      continue;
    }
    const inWindow = set.date >= windowStart;
    const outcome = performance(set, exercise, data);
    if ("reason" in outcome) {
      if (!excluded.has(exercise.name)) {
        excluded.set(exercise.name, outcome.reason);
      }
      if (inWindow && !unranked.has(exercise.name)) {
        unranked.set(exercise.name, { value: null, date: set.date });
      }
      continue;
    }
    const value = outcome.value;
    if (!data.standards.has(exercise.standard)) {
      if (!excluded.has(exercise.name)) {
        excluded.set(exercise.name, missingStandardReason(exercise));
      }
      if (inWindow && value > (unranked.get(exercise.name)?.value ?? 0)) {
        unranked.set(exercise.name, { value, date: set.date });
      }
      continue;
    }
    // Strictly greater, so ties keep the earliest set.
    if (inWindow && value > (best.get(exercise.name)?.value ?? 0)) {
      best.set(exercise.name, { value, date: set.date });
    }
  }
  for (const name of best.keys()) {
    excluded.delete(name);
  }
  // Without a body weight there are no thresholds: every best set stays unranked.
  if (bodyweight === undefined) {
    for (const [name, found] of best) {
      unranked.set(name, found);
      excluded.set(name, { code: "bodyweight_unknown_on_rank_date" });
    }
    best.clear();
  }

  const order = byMuscleThenName(data);
  const exercises: RankedExercise[] = [];
  const byMuscle = new Map<string, Position[]>();
  for (const name of [...best.keys()].sort(order)) {
    if (bodyweight === undefined) {
      continue; // never reached: `best` is empty without a body weight
    }
    const exercise = exerciseOf(data, name);
    const { value, date } = required(best, name);
    const rows = data.standards.get(exercise.standard) ?? [];
    const position = locate(
      value,
      thresholdsAt(rows, bodyweight),
      data.percentileAnchors,
    );
    const muscle = byMuscle.get(exercise.muscle) ?? [];
    muscle.push(position);
    byMuscle.set(exercise.muscle, muscle);
    exercises.push({
      kind: "exercise",
      exercise: name,
      muscle: exercise.muscle,
      measure: exercise.measure ?? "1rm",
      value,
      bestSetDate: date,
      ...position,
      ...rankLabel(data.scale, position),
    });
  }

  const muscles: MuscleRank[] = [];
  for (const [muscle, positions] of [...byMuscle].sort(([a], [b]) =>
    compareCodePoints(a, b),
  )) {
    const position = {
      level: mean(positions.map((p) => p.level)),
      percentile: mean(positions.map((p) => p.percentile)),
    };
    muscles.push({
      kind: "muscle",
      muscle,
      exerciseCount: positions.length,
      ...position,
      ...rankLabel(data.scale, position),
    });
  }

  const overall: OverallRank[] = [];
  if (muscles.length > 0) {
    const position = {
      level: mean(muscles.map((m) => m.level)),
      percentile: mean(muscles.map((m) => m.percentile)),
    };
    overall.push({
      kind: "overall",
      ...position,
      ...rankLabel(data.scale, position),
    });
  }

  const others: UnrankedExercise[] = [];
  for (const name of [...unranked.keys()].sort(order)) {
    if (best.has(name)) {
      continue;
    }
    const exercise = exerciseOf(data, name);
    const candidate = required(unranked, name);
    others.push({
      kind: "unranked_exercise",
      exercise: name,
      muscle: exercise.muscle,
      measure: exercise.measure ?? "1rm",
      value: candidate.value,
      bestSetDate: candidate.date,
      reason: required(excluded, name),
    });
  }

  return {
    referenceDate,
    windowStart,
    rows: [...exercises, ...muscles, ...overall, ...others],
    excluded,
    unknownExercises: [...unknown].sort(compareCodePoints),
  };
}

/** Date of the latest recorded set, used as the default reference date. */
export function latestSetDate(data: Pick<RankingData, "sets">): IsoDate {
  let latest: IsoDate | null = null;
  for (const set of data.sets) {
    if (latest === null || set.date > latest) {
      latest = set.date;
    }
  }
  if (latest === null) {
    throw new RangeError("No set recorded");
  }
  return latest;
}

/** One snapshot per session date, each from the sets up to that date only. */
export function rankHistory(data: RankingData): RankingSnapshot[] {
  const dates = [...new Set(data.sets.map((s) => s.date))].sort(
    compareCodePoints,
  );
  return dates.map((date) => rankAt(data, date));
}
