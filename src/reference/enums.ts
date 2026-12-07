import type { MappingStatus, Measure } from "../ranking/index.ts";

// The allowed values live here once. The file schemas and the database CHECK constraints
// both read these lists, so they cannot drift apart.
export const MEASURES = [
  "1rm",
  "reps",
  "time",
] as const satisfies readonly Measure[];

export const MAPPINGS = [
  "exact",
  "close",
  "to_verify",
  "to_confirm",
  "none",
] as const satisfies readonly MappingStatus[];

export const LOAD_ENTRY_KINDS = [
  "as_entered",
  "add_empty_weight",
  "not_comparable",
] as const;

export const SCALE_BASES = ["percentile", "level"] as const;

/** The name of each reference file, by the part of the data it holds. */
export const FILES = {
  exercises: "exercises.csv",
  exerciseNames: "exercise-names.csv",
  loadRules: "load-rules.csv",
  emptyWeights: "empty-weights.csv",
  standards: "thresholds.csv",
  percentileAnchors: "percentile-anchors.json",
  scale: "scale.json",
  profile: "profile.json",
} as const;

/** The files the ranking cannot do without. */
export const REQUIRED_FILES = [
  FILES.exercises,
  FILES.loadRules,
  FILES.emptyWeights,
  FILES.scale,
] as const;

/**
 * The files whose data a load replaces, so the database records which ones are loaded.
 * `profile.json` is not one: its body weights are added to the saved ones.
 */
export const STORED_FILES = [
  ...REQUIRED_FILES,
  FILES.exerciseNames,
  FILES.standards,
  FILES.percentileAnchors,
] as const;

export type StoredFile = (typeof STORED_FILES)[number];

/** The files compared as one block in a merge, since their rows have no key. */
export const BLOCK_FILES = [
  FILES.loadRules,
  FILES.percentileAnchors,
  FILES.scale,
] as const satisfies readonly StoredFile[];

/**
 * What a note of a hand edit records: a cell's value before its first edit, a row added,
 * a row deleted (one note per cell), or the original content of a block file.
 */
export const NOTE_KINDS = ["changed", "added", "deleted", "block"] as const;
