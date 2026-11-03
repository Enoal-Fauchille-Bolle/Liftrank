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
