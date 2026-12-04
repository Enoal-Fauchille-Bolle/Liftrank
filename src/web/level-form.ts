// The forms of « Percentiles des niveaux »: the list of percentiles, and a new level at
// the top, which waits in `src/db/pending-level.ts` until every standard row has it.
import type { PendingLevel, PendingRowId } from "../db/pending-level.ts";
import { pendingRowKey } from "../db/pending-level.ts";
import type { RankScale, StandardRow } from "../ranking/index.ts";
import type { ReferenceParts } from "../reference/types.ts";
import { compareFrench } from "./collate.ts";
import { text } from "./language.ts";
import { numberText, typedNumber } from "./standard-form.ts";

/**
 * The field a problem points to: `anchor-0` (zero) to `anchor-n`, `percentile` (the new
 * level's), `row-i` (the i-th row of the new level's screen) or `rank-i`.
 */
export interface LevelProblem {
  readonly field: string;
  readonly message: string;
}

/** A percentile typed with a comma or a point, from 0 to 100; undefined otherwise. */
function typedPercentile(value: string): number | undefined {
  const n = typedNumber(value);
  return n !== undefined && n <= 100 ? n : undefined;
}

/** The percentiles the list form gives, or its first problem. */
export function readAnchors(
  typed: readonly string[],
): readonly number[] | LevelProblem {
  const p = text().import.edit.levels.problems;
  const anchors: number[] = [];
  for (const [i, value] of typed.entries()) {
    const n = typedPercentile(value);
    if (n === undefined) {
      return { field: `anchor-${String(i)}`, message: p.percentile };
    }
    anchors.push(n);
  }
  return anchors;
}

/** One row of the new level's screen, with the value of its last level. */
export interface LevelRow extends PendingRowId {
  readonly last: number;
}

/** Every standard and draft row, standards in alphabetical order, rows by body weight. */
export function levelRows(
  standards: ReadonlyMap<string, readonly StandardRow[]>,
  drafts: ReadonlyMap<string, readonly StandardRow[]>,
): LevelRow[] {
  return [
    ...[...standards].map(([standard, rows]) => ({
      standard,
      rows,
      draft: false,
    })),
    ...[...drafts].map(([standard, rows]) => ({ standard, rows, draft: true })),
  ]
    .sort((a, b) => compareFrench(a.standard, b.standard))
    .flatMap(({ standard, rows, draft }) =>
      rows.map((r) => ({
        standard,
        draft,
        bodyweight: r.bodyweight,
        last: r.thresholds.at(-1) ?? 0,
      })),
    );
}

/** Whether the new level opens a gap that needs rank names: a level scale with one gap per level. */
export const needsRanks = (scale: RankScale | undefined, levels: number) =>
  scale?.basis === "level" && scale.levels.length === levels;

/** The rank names of a scale, from the lowest. */
export const scaleNames = (scale: RankScale | undefined): string[] =>
  scale === undefined
    ? []
    : scale.basis === "percentile"
      ? scale.ranks.map((r) => r.name)
      : [...scale.levels.flatMap((l) => l.divisions), scale.top];

/** The new level's form. */
export interface PendingTyped {
  readonly percentile: string;
  /** The value typed for each row, by `pendingRowKey`. */
  readonly values: ReadonlyMap<string, string>;
  readonly ranks: readonly string[];
}

/** The form of the saved pending level, or of a new one. */
export const pendingTyped = (
  pending: PendingLevel | undefined,
): PendingTyped => ({
  percentile: pending === undefined ? "" : numberText(pending.percentile),
  values: new Map(
    [...(pending?.values ?? [])].map(([key, v]) => [key, numberText(v)]),
  ),
  ranks: pending?.ranks ?? [],
});

export interface PendingRead {
  readonly percentile: number;
  readonly values: readonly (PendingRowId & { readonly value: number })[];
  readonly ranks: readonly string[];
}

/**
 * The new level the form gives, or its first problem: a percentile from 0 to 100, each
 * value typed above its row's last level (an empty one waits), and rank names not
 * already in the scale, each once (an empty one is left out).
 */
export function readPendingLevel(
  typed: PendingTyped,
  rows: readonly LevelRow[],
  taken: readonly string[],
): PendingRead | LevelProblem {
  const p = text().import.edit.levels.problems;
  const percentile = typedPercentile(typed.percentile);
  if (percentile === undefined) {
    return { field: "percentile", message: p.percentile };
  }
  const values: (PendingRowId & { value: number })[] = [];
  for (const [i, row] of rows.entries()) {
    const value = (typed.values.get(pendingRowKey(row)) ?? "").trim();
    if (value === "") continue;
    const n = typedNumber(value);
    const name = `${row.standard}, ${numberText(row.bodyweight)} kg`;
    if (n === undefined) {
      return { field: `row-${String(i)}`, message: p.value(name) };
    }
    if (n <= row.last) {
      return {
        field: `row-${String(i)}`,
        message: p.notAbove(name, numberText(row.last)),
      };
    }
    const { standard, draft, bodyweight } = row;
    values.push({ standard, draft, bodyweight, value: n });
  }
  const ranks: string[] = [];
  const names = new Set(taken);
  for (const [i, typedName] of typed.ranks.entries()) {
    const name = typedName.trim();
    if (name === "") continue;
    if (names.has(name)) {
      return { field: `rank-${String(i)}`, message: p.rankTaken(name) };
    }
    names.add(name);
    ranks.push(name);
  }
  return { percentile, values, ranks };
}

/** Whether the new level is complete: every row has its value, and the gap its ranks if needed. */
export const pendingComplete = (
  read: PendingRead,
  rows: readonly LevelRow[],
  ranksNeeded: boolean,
) =>
  read.values.length === rows.length && (!ranksNeeded || read.ranks.length > 0);

/** The rows of a standard with the new level's values added. */
const rowsWithLevel = (
  standard: string,
  draft: boolean,
  rows: readonly StandardRow[],
  values: ReadonlyMap<string, number>,
): StandardRow[] =>
  rows.map((r) => ({
    bodyweight: r.bodyweight,
    thresholds: [
      ...r.thresholds,
      values.get(
        pendingRowKey({ standard, draft, bodyweight: r.bodyweight }),
      ) ?? 0,
    ],
  }));

/** The saved data and the drafts with the complete new level added at the top. */
export function withLevelAdded(
  parts: ReferenceParts,
  drafts: ReadonlyMap<string, readonly StandardRow[]>,
  read: PendingRead,
  ranksNeeded: boolean,
): { changes: ReferenceParts; drafts: Map<string, StandardRow[]> } {
  const values = new Map(read.values.map((v) => [pendingRowKey(v), v.value]));
  const standards = new Map(
    [...(parts.standards ?? [])].map(([key, rows]): [string, StandardRow[]] => [
      key,
      rowsWithLevel(key, false, rows, values),
    ]),
  );
  const scale = parts.scale;
  const changes: ReferenceParts = {
    standards,
    percentileAnchors: [...(parts.percentileAnchors ?? []), read.percentile],
    ...(ranksNeeded && scale?.scale.basis === "level"
      ? {
          scale: {
            scale: {
              ...scale.scale,
              levels: [...scale.scale.levels, { divisions: read.ranks }],
            },
            emblems: scale.emblems,
          },
        }
      : {}),
  };
  return {
    changes,
    drafts: new Map(
      [...drafts].map(([key, rows]): [string, StandardRow[]] => [
        key,
        rowsWithLevel(key, true, rows, values),
      ]),
    ),
  };
}

const withoutTop = (rows: readonly StandardRow[]): StandardRow[] =>
  rows.map((r) => ({
    bodyweight: r.bodyweight,
    thresholds: r.thresholds.slice(0, -1),
  }));

/**
 * The saved data and the drafts without the top level: its percentile, its value in
 * every row, and on a level scale with one gap per level, the ranks of its gap.
 */
export function withTopLevelDeleted(
  parts: ReferenceParts,
  drafts: ReadonlyMap<string, readonly StandardRow[]>,
  levels: number,
): {
  changes: ReferenceParts;
  drafts: Map<string, StandardRow[]>;
  /** The ranks that go with the gap. */
  ranks: readonly string[];
} {
  const scale = parts.scale;
  let ranks: readonly string[] = [];
  let scaleChange: ReferenceParts = {};
  if (scale !== undefined && needsRanks(scale.scale, levels)) {
    const level = scale.scale as Extract<RankScale, { basis: "level" }>;
    ranks = level.levels.at(-1)?.divisions ?? [];
    const gone = new Set(ranks);
    scaleChange = {
      scale: {
        scale: { ...level, levels: level.levels.slice(0, -1) },
        emblems: new Map(
          [...scale.emblems].filter(([name]) => !gone.has(name)),
        ),
      },
    };
  }
  return {
    changes: {
      standards: new Map(
        [...(parts.standards ?? [])].map(
          ([key, rows]): [string, StandardRow[]] => [key, withoutTop(rows)],
        ),
      ),
      percentileAnchors: (parts.percentileAnchors ?? []).slice(0, -1),
      ...scaleChange,
    },
    drafts: new Map(
      [...drafts].map(([key, rows]): [string, StandardRow[]] => [
        key,
        withoutTop(rows),
      ]),
    ),
    ranks,
  };
}
