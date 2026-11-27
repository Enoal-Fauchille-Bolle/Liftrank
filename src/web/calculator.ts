import {
  bodyweightAt,
  comparableLoad,
  estimateOneRepMax,
  isoDate,
  latestBodyweight,
  locate,
  MAX_RIR,
  performance,
  rankLabel,
  thresholdsAt,
  type Exercise,
  type IsoDate,
  type Measure,
  type RankingData,
  type WorkoutSet,
} from "../ranking/index.ts";
import { compareFrench } from "./collate.ts";
import { currentRanks } from "./current-ranks.ts";
import { rankLadder } from "./history.ts";
import { neededChart, type NeededChart } from "./needed.ts";
import type { RankEmblem } from "../reference/types.ts";

/** How a load exercise is entered: a set as logged, or an e1RM typed directly. */
export type Mode = "sets" | "e1rm";
/** Unit of the effort field; the ranking itself always works in RIR. */
export type EffortUnit = "rir" | "rpe";

export type Field =
  "load" | "added" | "reps" | "effort" | "e1rm" | "duration" | "bodyweight";

export type FieldError =
  | { readonly kind: "required" }
  | { readonly kind: "number" }
  | { readonly kind: "range"; readonly min: number; readonly max: number }
  | { readonly kind: "whole" }
  | { readonly kind: "half" };

/** Where an out-of-range value was set back to, for the note under its field. */
export interface Clamp {
  readonly to: number;
  readonly bound: "min" | "max";
}

/** The form as typed, so a page with errors shows the values back. */
export type FormValues = Readonly<Record<Field, string>>;

/** Tier loads and e1RM go up by this step, so a shown load really reaches its rank. */
export const LOAD_STEP = 0.5;

const LIMITS: Readonly<
  Record<Exclude<Field, "effort">, { min: number; max: number }>
> = {
  load: { min: 0, max: 1000 },
  added: { min: 0, max: 1000 },
  reps: { min: 1, max: 300 },
  e1rm: { min: 0, max: 1000 },
  duration: { min: 1, max: 3600 },
  bodyweight: { min: 30, max: 200 },
};

export const EFFORT_LIMITS: Readonly<
  Record<EffortUnit, { min: number; max: number }>
> = {
  rir: { min: 0, max: 10 },
  rpe: { min: 0, max: 10 },
};

/** What one press of a field's − or + button changes: small, for trying values; big changes are typed. */
export const STEPS: Readonly<Record<Field, number>> = {
  load: 1,
  added: 1,
  reps: 1,
  effort: 0.5,
  e1rm: 1,
  duration: 1,
  bodyweight: 0.5,
};

/** The values a field accepts, the effort's depending on its unit. */
export const fieldLimits = (field: Field, unit: EffortUnit) =>
  field === "effort" ? EFFORT_LIMITS[unit] : LIMITS[field];

/** The fields shown for an exercise, in their order on the page. */
export function fieldsFor(measure: Measure, mode: Mode): readonly Field[] {
  if (measure === "time") return ["duration", "bodyweight"];
  if (measure === "reps") return ["added", "reps", "effort", "bodyweight"];
  return mode === "e1rm"
    ? ["e1rm", "bodyweight"]
    : ["load", "reps", "effort", "bodyweight"];
}

/** The field the tiers are stated in, which a row of the tiers fills. */
export function tierField(
  measure: Measure,
  mode: Mode,
): "load" | "e1rm" | "reps" | "duration" {
  if (measure === "time") return "duration";
  if (measure === "reps") return "reps";
  return mode === "e1rm" ? "e1rm" : "load";
}

/** A row of the tiers fills its field only with a value the field accepts. */
export function tierFits(
  field: ReturnType<typeof tierField>,
  min: number | undefined,
): min is number {
  return (
    min !== undefined && min >= LIMITS[field].min && min <= LIMITS[field].max
  );
}

/** The server's calendar day, which is the date of a set logged now. */
export function localIsoDate(now: Date): IsoDate {
  return isoDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

/** A set with every value missing, dated `date`, to fill in. */
const blankSet = (exercise: string, date: IsoDate): WorkoutSet => ({
  date,
  exercise,
  load: null,
  reps: null,
  rir: null,
  duration: null,
  warmup: false,
});

/** A set that any rankable exercise accepts, to find the ones that are not. */
function probe(exercise: Exercise, date: IsoDate): WorkoutSet {
  const set = blankSet(exercise.name, date);
  return exercise.measure === "time"
    ? { ...set, duration: 60 }
    : { ...set, reps: 1, load: exercise.measure === "1rm" ? 20 : null };
}

export interface MuscleGroup {
  readonly muscle: string;
  readonly exercises: readonly Exercise[];
}

/** The calculator opened on one exercise. */
export const calculatorPath = (name: string) =>
  `/calculator?exercise=${encodeURIComponent(name)}`;

/**
 * Whether the site can rank the exercise on `today`: a measure, a standard with
 * thresholds, and a load rule that counts the load.
 */
export function isCalculable(
  exercise: Exercise,
  data: RankingData,
  today: IsoDate,
): boolean {
  if (exercise.measure == null) return false;
  if ((data.standards.get(exercise.standard)?.length ?? 0) < 2) return false;
  // The form supplies its own body weight, so the stored weights never decide this.
  const weighed = { ...data, bodyweights: [{ date: today, bodyweight: 70 }] };
  return !("reason" in performance(probe(exercise, today), exercise, weighed));
}

/**
 * Exercises the site can rank on `today` (see `isCalculable`), grouped by muscle, in
 * the order of the ranking.
 */
export function calculableExercises(
  data: RankingData,
  today: IsoDate,
): MuscleGroup[] {
  const groups = new Map<string, Exercise[]>();
  const names = [...data.exercises.keys()].sort(compareFrench);
  for (const name of names) {
    const exercise = data.exercises.get(name);
    if (exercise === undefined || !isCalculable(exercise, data, today)) {
      continue;
    }
    const group = groups.get(exercise.muscle) ?? [];
    group.push(exercise);
    groups.set(exercise.muscle, group);
  }
  return [...groups]
    .sort(([a], [b]) => compareFrench(a, b))
    .map(([muscle, exercises]) => ({ muscle, exercises }));
}

/** Today's rule for the load, as the hint under the load field says it. */
export type LoadHint =
  | { readonly kind: "as_entered" }
  | {
      readonly kind: "add_empty_weight";
      readonly equipment: string;
      readonly kg: number;
    };

export function loadHint(
  data: RankingData,
  exercise: string,
  today: IsoDate,
): LoadHint {
  const rule = data.loadRules.find(
    (r) =>
      r.exercise === exercise &&
      r.from <= today &&
      (r.until === null || today <= r.until),
  );
  if (rule?.entry.kind === "add_empty_weight") {
    const kg = data.emptyWeights.get(rule.entry.equipment);
    if (kg !== undefined) {
      return { kind: "add_empty_weight", equipment: rule.entry.equipment, kg };
    }
  }
  return { kind: "as_entered" };
}

/**
 * Reads "82,5" as well as "82.5"; anything else is not a number. A negative value
 * reads too, so a load worked out below zero reports its range.
 */
function parseNumber(raw: string): number | undefined {
  const text = raw.trim().replace(",", ".");
  return /^-?\d+(\.\d+)?$/.test(text) ? Number(text) : undefined;
}

type Parsed =
  { readonly value: number | null } | { readonly error: FieldError };

function check(
  raw: string,
  limits: { min: number; max: number },
  options: { required: boolean; whole?: boolean; half?: boolean },
): Parsed {
  if (raw.trim() === "") {
    return options.required ? { error: { kind: "required" } } : { value: null };
  }
  const value = parseNumber(raw);
  if (value === undefined) return { error: { kind: "number" } };
  if (value < limits.min || value > limits.max) {
    return { error: { kind: "range", ...limits } };
  }
  if (options.whole === true && !Number.isInteger(value)) {
    return { error: { kind: "whole" } };
  }
  if (options.half === true && !Number.isInteger(value * 2)) {
    return { error: { kind: "half" } };
  }
  return { value };
}

/**
 * Values checked and converted: the effort is in RIR, blank meaning to failure, and a
 * blank added load means none.
 */
export interface Inputs {
  readonly load: number;
  readonly added: number;
  readonly reps: number;
  readonly rir: number;
  readonly e1rm: number;
  readonly duration: number;
  readonly bodyweight: number;
}

export function parseInputs(
  values: FormValues,
  fields: readonly Field[],
  unit: EffortUnit,
): { readonly inputs: Inputs } | { readonly errors: Map<Field, FieldError> } {
  const errors = new Map<Field, FieldError>();
  const read = (field: Field): number | null => {
    const parsed =
      field === "effort"
        ? check(values.effort, EFFORT_LIMITS[unit], {
            required: false,
            half: true,
          })
        : check(values[field], LIMITS[field], {
            required: field !== "added",
            whole: field === "reps" || field === "duration",
          });
    if ("error" in parsed) {
      errors.set(field, parsed.error);
      return null;
    }
    return parsed.value;
  };
  const got = new Map(fields.map((f) => [f, read(f)]));
  if (errors.size > 0) return { errors };
  const effort = got.get("effort") ?? null;
  const rir = effort === null ? 0 : unit === "rpe" ? 10 - effort : effort;
  return {
    inputs: {
      load: got.get("load") ?? 0,
      added: got.get("added") ?? 0,
      reps: got.get("reps") ?? 0,
      rir,
      e1rm: got.get("e1rm") ?? 0,
      duration: got.get("duration") ?? 0,
      bodyweight: got.get("bodyweight") ?? 0,
    },
  };
}

/** The quantity the tiers are stated in, and the step between two of its values. */
interface Axis {
  /** Performance in the exercise's measure for a value of this quantity. */
  readonly perform: (x: number) => number | undefined;
  readonly step: number;
  /** Smallest value accepted, in steps. */
  readonly first: number;
  /** The quantity the user typed. */
  readonly typed: number;
}

function axisOf(
  data: RankingData,
  exercise: Exercise,
  mode: Mode,
  inputs: Inputs,
  today: IsoDate,
): Axis {
  const set = blankSet(exercise.name, today);
  const scoped = {
    ...data,
    bodyweights: [{ date: today, bodyweight: inputs.bodyweight }],
  };
  const run = (s: WorkoutSet) => {
    const outcome = performance(s, exercise, scoped);
    return "value" in outcome ? outcome.value : undefined;
  };
  if (exercise.measure === "time") {
    return {
      perform: (x) => run({ ...set, duration: x }),
      step: 1,
      first: 1,
      typed: inputs.duration,
    };
  }
  if (exercise.measure === "reps") {
    return {
      perform: (x) =>
        run({ ...set, load: inputs.added, reps: x, rir: inputs.rir }),
      step: 1,
      first: 1,
      typed: inputs.reps,
    };
  }
  if (mode === "e1rm") {
    return { perform: (x) => x, step: LOAD_STEP, first: 0, typed: inputs.e1rm };
  }
  return {
    perform: (x) =>
      run({ ...set, load: x, reps: inputs.reps, rir: inputs.rir }),
    step: LOAD_STEP,
    first: 0,
    typed: inputs.load,
  };
}

export interface Tier {
  readonly rank: string;
  /** Smallest value of the typed quantity that reaches the rank, if any does. */
  readonly min: number | undefined;
}

export interface Result {
  /** Performance in the exercise's measure: e1RM, reps or seconds. */
  readonly value: number;
  readonly rank: string;
  readonly points: number;
  readonly percentile: number;
  readonly tiers: readonly Tier[];
  /** Index of the reached rank in `tiers`. */
  readonly current: number;
  /** The next rank, and how much of the typed quantity it still needs. */
  readonly next:
    | { readonly rank: string; readonly min: number; readonly missing: number }
    | undefined;
}

/** Steps beyond which a rank counts as out of reach. */
const MAX_STEPS = 2 ** 20;

/** Curve points drawn between two corners, for a quantity that is not a straight line of the performance. */
const BETWEEN = 4;

/**
 * The chart of what each rank needs, moved from the exercise's measure to the quantity
 * the tiers are stated in: each rank starts at its tier, the dot sits at the typed value.
 * Between two corners the performance moves in a straight line; the quantity is found
 * back from it, at a few points in between so a curved relation still draws right.
 */
export function quantityChart(
  data: RankingData,
  exercise: Exercise,
  mode: Mode,
  inputs: Inputs,
  today: IsoDate,
  result: Result,
  emblems: ReadonlyMap<string, RankEmblem>,
): NeededChart | undefined {
  const chart = neededChart(
    data,
    exercise,
    emblems,
    result.value,
    inputs.bodyweight,
  );
  if (chart?.current === undefined) return undefined;
  const axis = axisOf(data, exercise, mode, inputs, today);
  // The smallest quantity whose performance reaches `value`, the quantity rising with it.
  const quantityOf = (value: number): number | undefined => {
    const reaches = (x: number) => (axis.perform(x) ?? -Infinity) >= value;
    if (reaches(0)) return 0;
    let low = 0;
    let high = 1;
    while (!reaches(high)) {
      if (high >= MAX_STEPS) return undefined;
      low = high;
      high *= 2;
    }
    for (let i = 0; i < 50; i++) {
      const mid = (low + high) / 2;
      if (reaches(mid)) high = mid;
      else low = mid;
    }
    return high;
  };
  const corners = chart.points;
  const points = corners.flatMap((p, i) => {
    const after = corners[i + 1];
    const spots = [p];
    if (after !== undefined) {
      for (let k = 1; k <= BETWEEN; k++) {
        const t = k / (BETWEEN + 1);
        spots.push({
          x: p.x + t * (after.x - p.x),
          value: p.value + t * (after.value - p.value),
        });
      }
    }
    return spots.flatMap((s) => {
      const value = quantityOf(s.value);
      return value === undefined ? [] : [{ x: s.x, value }];
    });
  });
  const current = chart.current.index;
  const round = (n: number) => Math.round(n * 100) / 100;
  const ranks = chart.ranks.map((r, i) => {
    const shown = result.tiers[i]?.min ?? null;
    return {
      ...r,
      value: shown,
      shown,
      toGo: i <= current || shown === null ? null : round(shown - axis.typed),
    };
  });
  const following = ranks[current + 1];
  return {
    measure: chart.measure,
    ranks,
    points,
    current: { ...chart.current, value: axis.typed },
    ...(following?.shown == null
      ? {}
      : { next: { rank: following.rank, value: following.shown } }),
  };
}

/** Ranks a value as `rankAt` would, then finds the minimum of every rank by bisection. */
export function calculate(
  data: RankingData,
  exercise: Exercise,
  mode: Mode,
  inputs: Inputs,
  today: IsoDate,
): Result | undefined {
  const ladder = rankLadder(data.scale);
  const thresholds = thresholdsAt(
    data.standards.get(exercise.standard) ?? [],
    inputs.bodyweight,
  );
  const position = (value: number) =>
    locate(value, thresholds, data.percentileAnchors);
  const axis = axisOf(data, exercise, mode, inputs, today);
  // The rank only rises with the value, which is what makes the bisection valid.
  const indexAt = (steps: number) => {
    const value = axis.perform(steps * axis.step);
    if (value === undefined) return -1;
    return ladder.indexOf(rankLabel(data.scale, position(value)).rank);
  };
  const minSteps = (target: number): number | undefined => {
    let low = axis.first;
    if (indexAt(low) >= target) return low;
    let high = Math.max(1, low * 2);
    while (indexAt(high) < target) {
      if (high >= MAX_STEPS) return undefined;
      low = high;
      high *= 2;
    }
    // indexAt(low) < target <= indexAt(high)
    while (high - low > 1) {
      const mid = Math.floor((low + high) / 2);
      if (indexAt(mid) >= target) high = mid;
      else low = mid;
    }
    return high;
  };

  const value = axis.perform(axis.typed);
  if (value === undefined) return undefined;
  const at = position(value);
  const label = rankLabel(data.scale, at);
  const current = ladder.indexOf(label.rank);
  const tiers = ladder.map((rank, i) => {
    const steps = minSteps(i);
    return { rank, min: steps === undefined ? undefined : steps * axis.step };
  });
  const following = tiers[current + 1];
  return {
    value,
    rank: label.rank,
    points: label.points,
    percentile: at.percentile,
    tiers,
    current,
    next:
      following?.min === undefined
        ? undefined
        : {
            rank: following.rank,
            min: following.min,
            missing: following.min - axis.typed,
          },
  };
}

/** The best ranked set of an exercise, from the snapshot the home page shows. */
export interface BestSet {
  readonly set: WorkoutSet;
  /** Its performance in the exercise's measure, as the ranking counted it. */
  readonly value: number;
  /**
   * The load to type today for the same comparable load, when today's load rule
   * differs from the one of its date: plates logged alone become plates plus bar.
   */
  readonly load: number | null;
}

/** The load to type under today's rule for the comparable load the set had on its date. */
function loadToday(
  data: RankingData,
  set: WorkoutSet,
  today: IsoDate,
): number | null {
  if (set.load === null) return null;
  const counted = comparableLoad(set, data.loadRules, data.emptyWeights);
  if (!("value" in counted)) return set.load;
  const hint = loadHint(data, set.exercise, today);
  const added = hint.kind === "add_empty_weight" ? hint.kg : 0;
  const load = counted.value - added;
  return load < 0 ? set.load : load;
}

export function bestSets(
  data: RankingData,
  today: IsoDate,
): ReadonlyMap<string, BestSet> {
  const found = new Map<string, BestSet>();
  if (data.sets.length === 0) return found;
  for (const row of currentRanks(data).rows) {
    if (row.kind !== "exercise") continue;
    const exercise = data.exercises.get(row.exercise);
    if (exercise === undefined) continue;
    // The first set of that day with that performance, as the ranking picks it.
    const set = data.sets.find((s) => {
      if (s.exercise !== row.exercise || s.date !== row.bestSetDate) {
        return false;
      }
      if (s.warmup) return false;
      const outcome = performance(s, exercise, data);
      return "value" in outcome && outcome.value === row.value;
    });
    if (set !== undefined) {
      found.set(row.exercise, {
        set,
        value: row.value,
        load: loadToday(data, set, today),
      });
    }
  }
  return found;
}

/** "82.5" stays "82.5" and 47.368421 becomes "47.37", as a field shows a number. */
const fieldText = (n: number) => String(Math.round(n * 100) / 100);

/** Fields whose value the site works out, so the field shows it rounded. */
export type ExactField = "load" | "e1rm";

/**
 * The unrounded value behind a worked-out field. It counts while the field still shows
 * it; once the field is edited, the typed value counts.
 */
export type Exact = Readonly<Partial<Record<ExactField, number>>>;

/** The query keys that carry the exact values, as hidden fields. */
export const EXACT_KEYS: Readonly<Record<ExactField, string>> = {
  load: "exactLoad",
  e1rm: "exactE1rm",
};

export const EXACT_FIELDS: readonly ExactField[] = ["load", "e1rm"];

function readExact(query: Query): Exact {
  const exact: Partial<Record<ExactField, number>> = {};
  for (const field of EXACT_FIELDS) {
    const raw = query[EXACT_KEYS[field]];
    const n = raw === undefined || raw.trim() === "" ? NaN : Number(raw);
    if (Number.isFinite(n)) exact[field] = n;
  }
  return exact;
}

/** The exact values the fields still show; the others are dropped. */
function shownExact(exact: Exact, values: FormValues): Exact {
  const kept: Partial<Record<ExactField, number>> = {};
  for (const field of EXACT_FIELDS) {
    const n = exact[field];
    if (n !== undefined && values[field].trim() === fieldText(n)) {
      kept[field] = n;
    }
  }
  return kept;
}

/** Inputs with the exact value of each field that still shows it. */
function withExact(inputs: Inputs, values: FormValues, exact: Exact): Inputs {
  const shown = shownExact(exact, values);
  return {
    ...inputs,
    load: shown.load ?? inputs.load,
    e1rm: shown.e1rm ?? inputs.e1rm,
  };
}

/**
 * A typed number beyond a field's limits becomes the nearest limit, with a note saying so;
 * other values, even wrong ones, stay as typed for `parseInputs` to report.
 */
function clampTyped(
  values: FormValues,
  fields: readonly Field[],
  unit: EffortUnit,
): { values: FormValues; clamped: Map<Field, Clamp> } {
  const clamped = new Map<Field, Clamp>();
  const set: Record<Field, string> = { ...values };
  for (const field of fields) {
    const value = parseNumber(values[field]);
    if (value === undefined) continue;
    const { min, max } = fieldLimits(field, unit);
    const clamp: Clamp | undefined =
      value < min
        ? { to: min, bound: "min" }
        : value > max
          ? { to: max, bound: "max" }
          : undefined;
    if (clamp === undefined) continue;
    set[field] = fieldText(clamp.to);
    clamped.set(field, clamp);
  }
  return { values: set, clamped };
}

/**
 * A valid effort beyond the cap of the ranking (RIR above 4, RPE below 6): it is kept as
 * typed, but ranks as the cap.
 */
export function effortAboveCap(raw: string, unit: EffortUnit): boolean {
  const value = parseNumber(raw);
  const { min, max } = EFFORT_LIMITS[unit];
  if (value === undefined || value < min || value > max) return false;
  return (unit === "rpe" ? 10 - value : value) > MAX_RIR;
}

/** Equal but for the error of a division undone by a product. */
const same = (a: number, b: number) =>
  Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));

/** Fields of a load exercise that the other mode shows. */
const MODE_FIELDS: readonly Field[] = ["load", "reps", "effort", "e1rm"];

/**
 * A change of mode on the same exercise converts what was typed. Sets → e1RM ranks the
 * set; e1RM → sets keeps the reps and effort and works out the load, or takes those of
 * the best set when none were typed. Values that cannot be read leave the new field empty.
 * A result equal to the field's previous value, but for rounding error, keeps that value,
 * so a round trip gives back what was typed.
 */
function switchMode(
  data: RankingData,
  exercise: Exercise,
  to: Mode,
  typed: FormValues,
  exact: Exact,
  unit: EffortUnit,
  fromBest: FormValues,
  today: IsoDate,
): { values: FormValues; exact: Exact } {
  const target: ExactField = to === "e1rm" ? "e1rm" : "load";
  const source =
    to === "sets" && typed.reps.trim() === "" && fromBest.reps !== ""
      ? { ...typed, reps: fromBest.reps, effort: fromBest.effort }
      : typed;
  const empty = {
    values: { ...source, [target]: "" },
    exact: { ...exact, [target]: undefined },
  };
  const read: readonly Field[] =
    to === "e1rm" ? ["load", "reps", "effort"] : ["e1rm", "reps", "effort"];
  const parsed = parseInputs(source, read, unit);
  if ("errors" in parsed) return empty;
  const inputs = withExact(parsed.inputs, source, exact);

  let value: number;
  if (to === "e1rm") {
    const outcome = performance(
      {
        ...blankSet(exercise.name, today),
        load: inputs.load,
        reps: inputs.reps,
        rir: inputs.rir,
      },
      exercise,
      data,
    );
    if (!("value" in outcome)) return empty;
    value = outcome.value;
  } else {
    // Epley is proportional to the load, so the e1RM of 1 kg is the factor to divide by.
    const hint = loadHint(data, exercise.name, today);
    const added = hint.kind === "add_empty_weight" ? hint.kg : 0;
    value = inputs.e1rm / estimateOneRepMax(1, inputs.reps, inputs.rir) - added;
  }

  const previous =
    shownExact(exact, source)[target] ?? parseNumber(source[target]);
  if (previous !== undefined && same(previous, value)) {
    return { values: source, exact };
  }
  return {
    values: { ...source, [target]: fieldText(value) },
    exact: { ...exact, [target]: value },
  };
}

/** The form filled from a best set, its effort written in `unit`. */
export function valuesFromBest(
  best: BestSet | undefined,
  unit: EffortUnit,
  bodyweight: string,
): FormValues {
  const set = best?.set;
  const rir = set?.rir ?? null;
  const effort = rir === null ? "" : fieldText(unit === "rpe" ? 10 - rir : rir);
  return {
    load: best?.load == null ? "" : fieldText(best.load),
    added: best?.load == null ? "" : fieldText(best.load),
    reps: set?.reps == null ? "" : String(set.reps),
    effort,
    e1rm: best === undefined ? "" : fieldText(best.value),
    duration: set?.duration == null ? "" : String(set.duration),
    bodyweight,
  };
}

/** The effort typed in one unit, written in the other: RPE = 10 − RIR both ways. */
export function convertEffort(raw: string): string {
  const value = parseNumber(raw);
  return value === undefined || value < 0 || value > 10
    ? raw
    : fieldText(10 - value);
}

/** What the calculator page shows, read from the address of the form. */
export type CalculatorView =
  | {
      readonly state: "ready";
      readonly groups: readonly MuscleGroup[];
      readonly exercise: Exercise;
      readonly mode: Mode;
      readonly unit: EffortUnit;
      readonly fields: readonly Field[];
      /** Fields of the other mode, kept as hidden fields for a change of mode. */
      readonly carried: readonly Field[];
      readonly values: FormValues;
      /** Exact values the fields show rounded, sent back as hidden fields. */
      readonly exact: Exact;
      readonly errors: ReadonlyMap<Field, FieldError>;
      /** Fields whose out-of-range value was set back to a limit. */
      readonly clamped: ReadonlyMap<Field, Clamp>;
      /** The effort field shows a value that ranks as the cap. */
      readonly effortCapped: boolean;
      readonly hint: LoadHint;
      readonly result: Result | undefined;
      /**
       * What each rank needs at the typed body weight, stated in the quantity of the
       * tiers, the typed value marked; set with the result.
       */
      readonly needed: NeededChart | undefined;
      /** Set when the fields hold the best ranked set of the exercise. */
      readonly best:
        | {
            readonly date: IsoDate;
            /** The load logged then and the one typed now, when the rule changed. */
            readonly converted:
              { readonly logged: number; readonly today: number } | undefined;
          }
        | undefined;
      /** The latest recorded weight, `undefined` when none is recorded yet. */
      readonly profileBodyweight: number | undefined;
      readonly bodyweightChanged: boolean;
      /**
       * Set when the form can go back to the best ranked set, with RIR and the
       * profile body weight: the exercise has one and the form shows something else.
       */
      readonly restore: { readonly date: IsoDate } | undefined;
    }
  | { readonly state: "no-exercises" };

export type Query = Readonly<Record<string, string | undefined>>;

/** Identifies the exercise and mode the form was showing, sent back as a hidden field. */
export const formKey = (exercise: string, mode: Mode) => `${exercise}|${mode}`;

/**
 * The calculator filled with a logged set: its load under today's rule, as « Revenir à
 * votre meilleure série » does, its reps, its effort in RIR, its duration and the body
 * weight of its day, so the calculator ranks it as the page did. `undefined` when the
 * calculator cannot rank the exercise today.
 */
export function setCalculatorPath(
  data: RankingData,
  exercise: Exercise,
  set: WorkoutSet,
  today: IsoDate,
): string | undefined {
  if (exercise.measure == null || !isCalculable(exercise, data, today)) {
    return undefined;
  }
  const load = loadToday(data, set, today);
  const weight = bodyweightAt(data.bodyweights, set.date);
  const values: Partial<Record<Field, string>> = {
    load: load === null ? "" : fieldText(load),
    added: load === null ? "" : fieldText(load),
    reps: set.reps === null ? "" : String(set.reps),
    effort: set.rir === null ? "" : fieldText(set.rir),
    duration: set.duration === null ? "" : String(set.duration),
    // Without a weight on that date, the calculator keeps the profile's.
    ...(weight === undefined ? {} : { bodyweight: fieldText(weight) }),
  };
  const query = new URLSearchParams({
    exercise: exercise.name,
    mode: "sets",
    // The form the values belong to, so the calculator keeps them.
    prev: formKey(exercise.name, "sets"),
  });
  for (const field of fieldsFor(exercise.measure, "sets")) {
    const value = values[field];
    if (value !== undefined) query.set(field, value);
  }
  return `/calculator?${query.toString()}`;
}

const FIELDS: readonly Field[] = [
  "load",
  "added",
  "reps",
  "effort",
  "e1rm",
  "duration",
  "bodyweight",
];

/**
 * A new exercise starts from the best ranked set; otherwise the typed values are
 * checked and ranked. A change of mode converts the typed values (see `switchMode`),
 * and a change of effort unit converts the typed effort.
 * `restore` starts from the best set again, in RIR with the profile body weight,
 * keeping the mode, so it gives the same form whatever was typed before.
 * Out-of-range values are set back to the nearest limit, except in `live` requests,
 * sent while the person types: there the range error dims the result instead.
 */
export function buildCalculator(
  data: RankingData,
  query: Query,
  today: IsoDate,
  emblems: ReadonlyMap<string, RankEmblem> = new Map(),
): CalculatorView {
  const groups = calculableExercises(data, today);
  const all = groups.flatMap((g) => g.exercises);
  const exercise = all.find((e) => e.name === query["exercise"]) ?? all[0];
  if (exercise === undefined) return { state: "no-exercises" };
  const measure = exercise.measure ?? "1rm";
  const mode: Mode =
    measure === "1rm" && query["mode"] === "e1rm" ? "e1rm" : "sets";
  const restoring = query["restore"] !== undefined;
  const unit: EffortUnit =
    !restoring && query["unit"] === "rpe" ? "rpe" : "rir";
  const fields = fieldsFor(measure, mode);
  const carried =
    measure === "1rm" ? MODE_FIELDS.filter((f) => !fields.includes(f)) : [];
  const other: Mode = mode === "sets" ? "e1rm" : "sets";
  const switching =
    !restoring &&
    measure === "1rm" &&
    query["prev"] === formKey(exercise.name, other);
  const fresh =
    !switching && (restoring || query["prev"] !== formKey(exercise.name, mode));
  const best = bestSets(data, today).get(exercise.name);
  const profileBodyweight = latestBodyweight(data.bodyweights);
  const bodyweight =
    (restoring ? undefined : query["bodyweight"]) ??
    (profileBodyweight === undefined ? "" : fieldText(profileBodyweight));

  let values: FormValues;
  let exact: Exact;
  let clamped = new Map<Field, Clamp>();
  if (fresh) {
    values = valuesFromBest(best, unit, bodyweight);
    exact = best === undefined ? {} : { e1rm: best.value };
    if (best?.load != null) exact = { ...exact, load: best.load };
  } else {
    const typed = Object.fromEntries(
      FIELDS.map((f) => [f, query[f] ?? ""]),
    ) as Record<Field, string>;
    const previousUnit = query["prevUnit"];
    if (
      (previousUnit === "rir" || previousUnit === "rpe") &&
      previousUnit !== unit
    ) {
      typed.effort = convertEffort(typed.effort);
    }
    values = typed;
    if (query["live"] === undefined) {
      // The fields the person was looking at: before a change of mode, the other mode's.
      const shown = switching ? fieldsFor(measure, other) : fields;
      ({ values, clamped } = clampTyped(typed, shown, unit));
    }
    exact = readExact(query);
    if (switching) {
      ({ values, exact } = switchMode(
        data,
        exercise,
        mode,
        values,
        exact,
        unit,
        valuesFromBest(best, unit, values.bodyweight),
        today,
      ));
    }
  }
  exact = shownExact(exact, values);

  const evaluate = (typed: FormValues, known: Exact) => {
    // A fresh form without a best set is simply empty: no error to show yet.
    const parsed =
      fresh && best === undefined
        ? undefined
        : parseInputs(typed, fields, unit);
    const inputs =
      parsed !== undefined && "inputs" in parsed
        ? withExact(parsed.inputs, typed, known)
        : undefined;
    const result =
      inputs === undefined
        ? undefined
        : calculate(data, exercise, mode, inputs, today);
    return { parsed, inputs, result };
  };
  let { parsed, inputs, result } = evaluate(values, exact);

  // A pressed row of the tiers puts its value in the field the tiers are stated in.
  const row = /^\d+$/.test(query["tier"] ?? "")
    ? result?.tiers[Number(query["tier"])]
    : undefined;
  const target = tierField(measure, mode);
  if (!fresh && row !== undefined && tierFits(target, row.min)) {
    values = { ...values, [target]: fieldText(row.min) };
    clamped = new Map([...clamped].filter(([f]) => f !== target));
    exact = shownExact(exact, values);
    ({ parsed, inputs, result } = evaluate(values, exact));
  }

  const fromBest = valuesFromBest(best, unit, values.bodyweight);
  const holdsBest =
    best !== undefined &&
    result !== undefined &&
    fields.every((f) => f === "bodyweight" || values[f].trim() === fromBest[f]);
  const bodyweightChanged =
    inputs !== undefined &&
    profileBodyweight !== undefined &&
    inputs.bodyweight !== profileBodyweight;
  return {
    state: "ready",
    groups,
    exercise,
    mode,
    unit,
    fields,
    carried,
    values,
    exact,
    errors:
      parsed !== undefined && "errors" in parsed ? parsed.errors : new Map(),
    clamped: new Map([...clamped].filter(([f]) => fields.includes(f))),
    effortCapped:
      fields.includes("effort") && effortAboveCap(values.effort, unit),
    hint: loadHint(data, exercise.name, today),
    result,
    needed:
      result === undefined || inputs === undefined
        ? undefined
        : quantityChart(data, exercise, mode, inputs, today, result, emblems),
    best: holdsBest
      ? {
          date: best.set.date,
          converted:
            (fields.includes("load") || fields.includes("added")) &&
            best.set.load !== null &&
            best.load !== null &&
            best.load !== best.set.load
              ? { logged: best.set.load, today: best.load }
              : undefined,
        }
      : undefined,
    profileBodyweight,
    bodyweightChanged,
    restore:
      best === undefined || (holdsBest && unit === "rir" && !bodyweightChanged)
        ? undefined
        : { date: best.set.date },
  };
}
