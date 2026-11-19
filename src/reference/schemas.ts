import { z } from "zod";
import type { Exercise, LoadRule } from "../ranking/index.ts";
import { emptyAsNull, nonEmpty, notNegative } from "../csv/cells.ts";
import { LOAD_ENTRY_KINDS, MAPPINGS, MEASURES } from "./enums.ts";

const isoDate = z.iso.date("expected a date written YYYY-MM-DD");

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

export const exerciseNameColumns = ["source", "name", "exercise"] as const;

export const exerciseNameRow = z.strictObject({
  source: nonEmpty,
  name: nonEmpty,
  exercise: nonEmpty,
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

const datedBodyweight = z.strictObject({
  date: isoDate,
  bodyweight: z.number().positive(),
});

/** Every weight carries its date: an undated one would be a guess for the past. */
export const profileFile = z.strictObject({
  bodyweights: z
    .array(datedBodyweight, {
      error: (issue) =>
        issue.input === undefined
          ? 'expected "bodyweights", a list of { "date": "YYYY-MM-DD", "bodyweight": kg }: every weight needs a date'
          : undefined,
    })
    .superRefine((weights, ctx) => {
      const seen = new Set<string>();
      for (const { date } of weights) {
        if (seen.has(date)) {
          ctx.addIssue({
            code: "custom",
            message: `date ${date} appears twice`,
            input: date,
          });
        }
        seen.add(date);
      }
    }),
});

const hexColor = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, "expected a colour written #rrggbb");

/** How the site draws the emblem of a rank; the ranking itself never reads these. */
const emblemFields = {
  colors: z.record(nonEmpty, hexColor).optional(),
  dots: z.record(nonEmpty, z.number().int().min(1).max(12)).optional(),
  families: z.record(nonEmpty, nonEmpty).optional(),
};

const percentileScale = z.strictObject({
  basis: z.literal("percentile"),
  ceiling: z.number().gt(0).max(100).nullable(),
  ranks: z
    .array(z.strictObject({ name: nonEmpty, share: z.number().positive() }))
    .min(1),
  ...emblemFields,
});

const levelScale = z.strictObject({
  basis: z.literal("level"),
  levels: z
    .array(z.strictObject({ divisions: z.array(nonEmpty).min(1) }))
    .min(1),
  top: nonEmpty,
  ...emblemFields,
});

export const rankScaleFile = z.discriminatedUnion("basis", [
  percentileScale,
  levelScale,
]);
