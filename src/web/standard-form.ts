// The forms of « Standards de force »: a standard's name, and one body-weight row with
// its level thresholds. Drafts (fewer than two rows) are kept apart from the saved
// standards, in `src/db/standard-drafts.ts`.
import type { Exercise, StandardRow } from "../ranking/index.ts";
import type { ReferenceParts } from "../reference/types.ts";
import { localized, text } from "./language.ts";

/** The name form, for a new standard or a rename. */
export interface StandardKeyTyped {
  /** The name before this edit; empty for a new standard. */
  readonly original: string;
  readonly key: string;
}

/** The row form of one standard. */
export interface StandardRowTyped {
  readonly standard: string;
  /** The body weight before this edit, as `String(bodyweight)`; empty for a new row. */
  readonly original: string;
  readonly bodyweight: string;
  readonly levels: readonly string[];
}

/** The field a problem points to: the name, the body weight or a level from 1. */
export type StandardField = "key" | "bodyweight" | number;

export interface StandardProblem {
  readonly field: StandardField;
  readonly message: string;
}

const numberFormat = localized(
  (locale) =>
    new Intl.NumberFormat(locale, {
      maximumFractionDigits: 10,
      useGrouping: false,
    }),
);
/** "80", "82,5": a body weight or a threshold as the screens write it. */
export const numberText = (value: number) => numberFormat().format(value);

/**
 * The number of levels a row has: one less than the anchors, or the saved rows' count
 * without anchors; undefined when neither is saved.
 */
export function levelCount(parts: ReferenceParts): number | undefined {
  const anchors = parts.percentileAnchors;
  if (anchors !== undefined && anchors.length > 1) return anchors.length - 1;
  for (const rows of parts.standards?.values() ?? []) {
    const first = rows[0];
    if (first) return first.thresholds.length;
  }
  return undefined;
}

/** A number typed with a comma or a point; undefined when it is not one. */
export function typedNumber(value: string): number | undefined {
  const v = value.trim().replace(",", ".");
  return /^\d+(\.\d+)?$/.test(v) ? Number(v) : undefined;
}

/** The name the form gives, or its problem. Taken: a saved standard's or a draft's. */
export function readStandardKey(
  typed: StandardKeyTyped,
  taken: ReadonlySet<string>,
): string | StandardProblem {
  const p = text().import.edit.standards.problems;
  const key = typed.key.trim();
  if (key === "") return { field: "key", message: p.keyEmpty };
  if (key !== typed.original && taken.has(key)) {
    return { field: "key", message: p.taken(key) };
  }
  return key;
}

/** The form of a saved row, before any change. */
export function standardRowTyped(
  standard: string,
  row: StandardRow,
): StandardRowTyped {
  return {
    standard,
    original: String(row.bodyweight),
    bodyweight: numberText(row.bodyweight),
    levels: row.thresholds.map(numberText),
  };
}

/** The form of a new row with `levels` empty levels. */
export const newStandardRow = (
  standard: string,
  levels: number,
): StandardRowTyped => ({
  standard,
  original: "",
  bodyweight: "",
  levels: Array.from({ length: levels }, () => ""),
});

/** The saved row a typed `original` names, by its written body weight. */
export const rowOf = (rows: readonly StandardRow[], original: string) =>
  rows.find((r) => String(r.bodyweight) === original);

/**
 * The row the form gives, or its first problem: a body weight above 0 that no other row
 * holds, and thresholds of 0 or more, each above the one before, as `thresholds.csv`
 * requires.
 */
export function readStandardRow(
  typed: StandardRowTyped,
  rows: readonly StandardRow[],
): StandardRow | StandardProblem {
  const p = text().import.edit.standards.problems;
  const bodyweight = typedNumber(typed.bodyweight);
  if (bodyweight === undefined || bodyweight <= 0) {
    return { field: "bodyweight", message: p.bodyweightInvalid };
  }
  const other = rows.find(
    (r) =>
      r.bodyweight === bodyweight && String(r.bodyweight) !== typed.original,
  );
  if (other) {
    return {
      field: "bodyweight",
      message: p.bodyweightTaken(numberText(bodyweight)),
    };
  }
  const thresholds: number[] = [];
  for (const [i, typedLevel] of typed.levels.entries()) {
    const value = typedNumber(typedLevel);
    const level = i + 1;
    if (value === undefined) {
      return { field: level, message: p.levelInvalid(level) };
    }
    if (i > 0 && value <= (thresholds[i - 1] ?? 0)) {
      return { field: level, message: p.notRising(level) };
    }
    thresholds.push(value);
  }
  return { bodyweight, thresholds };
}

/** The rows with `row` in place of the one at `original`, by body weight. */
export function withStandardRow(
  rows: readonly StandardRow[],
  original: string,
  row: StandardRow,
): StandardRow[] {
  return [...rows.filter((r) => String(r.bodyweight) !== original), row].sort(
    (a, b) => a.bodyweight - b.bodyweight,
  );
}

/** The rows without the one at `original`. */
export const withoutStandardRow = (
  rows: readonly StandardRow[],
  original: string,
) => rows.filter((r) => String(r.bodyweight) !== original);

/** The standards with `key` holding `rows`, a new key going at the end. */
export function withStandard(
  standards: ReadonlyMap<string, readonly StandardRow[]>,
  key: string,
  rows: readonly StandardRow[],
): Map<string, readonly StandardRow[]> {
  return new Map([...standards, [key, rows]]);
}

/** The standards with `from` renamed `to`, in the same position. */
export function renamedStandard(
  standards: ReadonlyMap<string, readonly StandardRow[]>,
  from: string,
  to: string,
): Map<string, readonly StandardRow[]> {
  return new Map(
    [...standards].map(([key, rows]): [string, readonly StandardRow[]] => [
      key === from ? to : key,
      rows,
    ]),
  );
}

/** The exercises of the catalog using the standard `key`. */
export const standardUsers = (
  exercises: ReadonlyMap<string, Exercise> | undefined,
  key: string,
): string[] =>
  [...(exercises?.values() ?? [])]
    .filter((e) => e.standard === key)
    .map((e) => e.name);

/** The catalog with the exercises of standard `from` moved to `to`. */
export function exercisesRenamedStandard(
  exercises: ReadonlyMap<string, Exercise>,
  from: string,
  to: string,
): Map<string, Exercise> {
  return new Map(
    [...exercises].map(([name, e]): [string, Exercise] => [
      name,
      e.standard === from ? { ...e, standard: to } : e,
    ]),
  );
}
