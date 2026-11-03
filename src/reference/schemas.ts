import { z } from "zod";
import type { Exercise, LoadRule, RankScale } from "../ranking/index.ts";
import { LOAD_ENTRY_KINDS, MAPPINGS, MEASURES } from "./enums.ts";

// Cells arrive as trimmed strings. `z.coerce.number()` is avoided on purpose: it turns
// an empty cell into 0, and "empty" and "0" mean different things in the data.
const isNumber = (s: string) => s !== "" && Number.isFinite(Number(s));
export const nonEmpty = z.string().min(1, "must not be empty");
const num = z.string().refine(isNumber, "expected a number").transform(Number);
export const positive = num.refine((n) => n > 0, "must be greater than 0");
export const notNegative = num.refine((n) => n >= 0, "must not be negative");
const isoDate = z.iso.date("expected a date written YYYY-MM-DD");
const emptyAsNull = <T extends z.ZodType>(schema: T) =>
  z.union([z.literal("").transform(() => null), schema]);

export const exerciseColumns = [
  "name",
  "muscle",
  "standard",
  "measure",
  "mapping",
] as const;

export const exerciseRow = z
  .strictObject({
    name: nonEmpty,
    muscle: nonEmpty,
    standard: z.string(),
    measure: emptyAsNull(z.enum(MEASURES)),
    mapping: z.enum(MAPPINGS),
  })
  .transform((row): Exercise => row);

export const loadRuleColumns = [
  "exercise",
  "from",
  "until",
  "entry",
  "equipment",
  "comment",
] as const;

export const loadRuleRow = z
  .strictObject({
    exercise: nonEmpty,
    from: isoDate,
    until: emptyAsNull(isoDate),
    entry: z.enum(LOAD_ENTRY_KINDS),
    equipment: z.string(),
    comment: z.string(),
  })
  .superRefine((row, ctx) => {
    const problem = (path: string, message: string) => {
      ctx.addIssue({ code: "custom", message, path: [path] });
    };
    if (row.until !== null && row.until < row.from) {
      problem("until", "must not be before `from`");
    }
    if (row.entry === "add_empty_weight" && row.equipment === "") {
      problem("equipment", "required for add_empty_weight");
    }
    if (row.entry !== "add_empty_weight" && row.equipment !== "") {
      problem("equipment", "only allowed for add_empty_weight");
    }
    if (row.entry !== "not_comparable" && row.comment !== "") {
      problem("comment", "only allowed for not_comparable");
    }
  })
  .transform((row): LoadRule => {
    const entry: LoadRule["entry"] =
      row.entry === "add_empty_weight"
        ? { kind: "add_empty_weight", equipment: row.equipment }
        : row.entry === "not_comparable"
          ? { kind: "not_comparable", comment: row.comment || null }
          : { kind: "as_entered" };
    return { exercise: row.exercise, from: row.from, until: row.until, entry };
  });

export const emptyWeightColumns = ["equipment", "weight_kg"] as const;

export const emptyWeightRow = z.strictObject({
  equipment: nonEmpty,
  weight_kg: notNegative,
});

/** Anchors are percentiles, so they stay within 0 to 100. */
export const percentileAnchorsFile = z
  .array(z.number().min(0).max(100))
  .min(3, "needs at least 3 values: zero and two thresholds");

export const profileFile = z.strictObject({
  bodyweight: z.number().positive(),
});

const percentileScale = z.strictObject({
  basis: z.literal("percentile"),
  ceiling: z.number().gt(0).max(100).nullable(),
  ranks: z
    .array(z.strictObject({ name: nonEmpty, share: z.number().positive() }))
    .min(1),
});

const levelScale = z.strictObject({
  basis: z.literal("level"),
  levels: z
    .array(z.strictObject({ divisions: z.array(nonEmpty).min(1) }))
    .min(1),
  top: nonEmpty,
});

export const rankScaleFile: z.ZodType<RankScale> = z.discriminatedUnion(
  "basis",
  [percentileScale, levelScale],
);
