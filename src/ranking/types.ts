/** Calendar date written `YYYY-MM-DD`. */
export type IsoDate = string;

/** What an exercise is ranked on: estimated one-rep max (kg), estimated max reps, or seconds held. */
export type Measure = "1rm" | "reps" | "time";

/** How closely an exercise matches its strength standard. */
export type MappingStatus =
  "exact" | "close" | "to_verify" | "to_confirm" | "none";

export interface Exercise {
  readonly name: string;
  readonly muscle: string;
  /** Key into the standards table; empty when no standard applies. */
  readonly standard: string;
  /** `null` for cardio: tracked, never ranked. */
  readonly measure: Measure | null;
  readonly mapping: MappingStatus;
}

/** How the load of an exercise was entered during a date range. */
export type LoadEntry =
  | { readonly kind: "as_entered" }
  | { readonly kind: "add_empty_weight"; readonly equipment: string }
  | { readonly kind: "not_comparable"; readonly comment: string | null };

export interface LoadRule {
  readonly exercise: string;
  readonly from: IsoDate;
  /** Last day included; `null` when the rule is still in force. */
  readonly until: IsoDate | null;
  readonly entry: LoadEntry;
}

export interface WorkoutSet {
  readonly date: IsoDate;
  readonly exercise: string;
  /** Kilograms, `null` when not entered. */
  readonly load: number | null;
  readonly reps: number | null;
  /** Repetitions in reserve, `null` when unknown. */
  readonly rir: number | null;
  /** Seconds. */
  readonly duration: number | null;
  readonly warmup: boolean;
}

/** Level thresholds of one standard at one body weight, in the exercise's measure. */
export interface StandardRow {
  readonly bodyweight: number;
  readonly thresholds: readonly number[];
}

/** Body weight in force from a date until the next dated weight. */
export interface DatedBodyweight {
  readonly date: IsoDate;
  /** Kilograms. */
  readonly bodyweight: number;
}

/** Converts a set with added load into equivalent repetitions at body weight. */
export type AddedLoadConversion = (input: {
  readonly bodyweight: number;
  readonly addedLoad: number;
  /** Repetitions plus repetitions in reserve. */
  readonly estimatedMax: number;
}) => number;

export interface PercentileRank {
  readonly name: string;
  /** Share of the population; shares are normalized to 100. */
  readonly share: number;
}

/** Ranks spread over the population by percentile. */
export interface PercentileScale {
  readonly basis: "percentile";
  /** Percentile treated as the top of the scale, or `null` to use 100. */
  readonly ceiling: number | null;
  readonly ranks: readonly PercentileRank[];
}

/** Each standard level split into equal divisions along its threshold range. */
export interface LevelScale {
  readonly basis: "level";
  /** One entry per level, from below the first threshold upwards. */
  readonly levels: readonly { readonly divisions: readonly string[] }[];
  /** Rank reached at the last threshold. */
  readonly top: string;
}

export type RankScale = PercentileScale | LevelScale;

export interface RankingData {
  readonly exercises: ReadonlyMap<string, Exercise>;
  readonly loadRules: readonly LoadRule[];
  /** Empty weight in kg per equipment; a missing entry means unknown. */
  readonly emptyWeights: ReadonlyMap<string, number>;
  readonly standards: ReadonlyMap<string, readonly StandardRow[]>;
  /** Percentile at zero and at each threshold, so one more entry than thresholds. */
  readonly percentileAnchors: readonly number[];
  readonly scale: RankScale;
  /** Sorted by date, one per date. Before the first one, no body weight is known. */
  readonly bodyweights: readonly DatedBodyweight[];
  /** Sets in recording order: on equal performance the first one wins. */
  readonly sets: readonly WorkoutSet[];
  /** Without it, a `reps` set with added load stays unranked. */
  readonly convertAddedLoad?: AddedLoadConversion;
}

export type UnrankedReason =
  | { readonly code: "duration_missing" }
  | { readonly code: "reps_missing" }
  | { readonly code: "load_missing" }
  | { readonly code: "load_not_comparable"; readonly comment: string | null }
  | { readonly code: "unknown_empty_weight"; readonly equipment: string }
  | { readonly code: "added_load_unsupported" }
  | { readonly code: "bodyweight_unknown_on_set_date" }
  | { readonly code: "bodyweight_unknown_on_rank_date" }
  | { readonly code: "mapping_uncertain"; readonly mapping: MappingStatus }
  | { readonly code: "no_standard" };

export interface RankLabel {
  readonly rank: string;
  /** 0 to 99 inside the division; always 0 for the last rank. */
  readonly points: number;
}

/** Where a performance sits: level index plus fraction, and estimated percentile. */
export interface Position {
  readonly level: number;
  readonly percentile: number;
}

export interface RankedExercise extends RankLabel, Position {
  readonly kind: "exercise";
  readonly exercise: string;
  readonly muscle: string;
  readonly measure: Measure;
  readonly value: number;
  readonly bestSetDate: IsoDate;
}

export interface UnrankedExercise {
  readonly kind: "unranked_exercise";
  readonly exercise: string;
  readonly muscle: string;
  readonly measure: Measure;
  /** Best usable performance in the window, `null` when none was usable. */
  readonly value: number | null;
  /** Date of that performance, or of the first unusable set in the window. */
  readonly bestSetDate: IsoDate;
  readonly reason: UnrankedReason;
}

export interface MuscleRank extends RankLabel, Position {
  readonly kind: "muscle";
  readonly muscle: string;
  readonly exerciseCount: number;
}

export interface OverallRank extends RankLabel, Position {
  readonly kind: "overall";
}

export type RankingRow =
  RankedExercise | MuscleRank | OverallRank | UnrankedExercise;

export interface RankingSnapshot {
  readonly referenceDate: IsoDate;
  readonly windowStart: IsoDate;
  /** Ranked exercises, muscles, overall, then unranked exercises. */
  readonly rows: readonly RankingRow[];
  /** First reason each exercise could not be ranked, up to the reference date. */
  readonly excluded: ReadonlyMap<string, UnrankedReason>;
  /** Exercises named by sets but missing from the catalog, sorted. */
  readonly unknownExercises: readonly string[];
}
