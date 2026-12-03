import {
  cellPlace,
  isKeyedFile,
  rowId,
  sameCells,
  type Cells,
} from "./cells.ts";
import { FILES, type StoredFile } from "./enums.ts";

/** One file seen three ways: the last file loaded, the saved data, the file sent. */
export interface MergeSides {
  readonly last: Cells;
  readonly yours: Cells;
  readonly file: Cells;
}

/**
 * What the merge does with a change when nothing is overturned: take the file's side,
 * keep yours, nothing to pick because both sides agree, or a conflict to resolve.
 */
export type Outcome = "file" | "yours" | "same" | "conflict";

/** The side picked for a change: the file sent, or the saved data. */
export type Side = "file" | "yours";

/** A row of a keyed file, by column; `undefined` when the side does not hold it. */
export type Row = ReadonlyMap<string, string | null> | undefined;

/** One change of a merge, with what each side holds and the automatic result. */
export type MergeChange =
  | {
      readonly kind: "cell";
      readonly id: string;
      readonly file: StoredFile;
      /** The cell's place: see `cellId`. */
      readonly cell: string;
      readonly last: string | null | undefined;
      readonly yours: string | null | undefined;
      readonly theirs: string | null | undefined;
      readonly outcome: Outcome;
    }
  | {
      readonly kind: "row";
      readonly id: string;
      readonly file: StoredFile;
      /** The row's place: see `rowId`. */
      readonly row: string;
      readonly last: Row;
      readonly yours: Row;
      readonly theirs: Row;
      readonly outcome: Outcome;
    }
  | {
      readonly kind: "block";
      readonly id: string;
      /** One block file, or the thresholds and the anchors when the levels change. */
      readonly files: readonly StoredFile[];
      readonly last: ReadonlyMap<StoredFile, Cells>;
      readonly yours: ReadonlyMap<StoredFile, Cells>;
      readonly theirs: ReadonlyMap<StoredFile, Cells>;
      readonly outcome: Outcome;
    };

/** The merge of the files sent: every change, in the files' order. */
export interface Merge {
  /** The files sent, which a merge result replaces. */
  readonly sent: ReadonlySet<StoredFile>;
  /** The sides of each file sent, plus the saved anchors when only the thresholds were. */
  readonly sides: ReadonlyMap<StoredFile, MergeSides>;
  readonly changes: readonly MergeChange[];
}

/** Only one side changed wins; the same change on both is no conflict. */
function outcome<T>(last: T, yours: T, file: T, same: (a: T, b: T) => boolean) {
  if (same(yours, file)) return "same" as const;
  if (same(yours, last)) return "file" as const;
  if (same(file, last)) return "yours" as const;
  return "conflict" as const;
}

function rowsOf(cells: Cells) {
  const rows = new Map<string, Map<string, string | null>>();
  for (const [id, value] of cells) {
    const key = rowId(id);
    const row = rows.get(key) ?? new Map<string, string | null>();
    row.set(cellPlace(id).field, value);
    rows.set(key, row);
  }
  return rows;
}

const sameRow = (a: Row, b: Row) =>
  a === undefined || b === undefined ? a === b : sameCells(a, b);

const sameValue = (a: unknown, b: unknown) => a === b;

/** The highest level a thresholds file holds, 0 without any row. */
function levels(cells: Cells) {
  let n = 0;
  for (const id of cells.keys()) {
    const level = /^level_(\d+)$/.exec(cellPlace(id).field);
    if (level) n = Math.max(n, Number(level[1]));
  }
  return n;
}

function keyedChanges(file: StoredFile, sides: MergeSides): MergeChange[] {
  const last = rowsOf(sides.last);
  const yours = rowsOf(sides.yours);
  const theirs = rowsOf(sides.file);
  const changes: MergeChange[] = [];
  const rows = new Set([...theirs.keys(), ...yours.keys(), ...last.keys()]);
  for (const row of rows) {
    const [l, y, t] = [last.get(row), yours.get(row), theirs.get(row)];
    if (y === undefined || t === undefined) {
      const result = outcome(l, y, t, sameRow);
      // Deleted on both sides: nothing left to show.
      if (y === undefined && t === undefined) continue;
      changes.push({
        kind: "row",
        id: `row:${file}:${row}`,
        file,
        row,
        last: l,
        yours: y,
        theirs: t,
        outcome: result,
      });
      continue;
    }
    // On both sides: cell by cell, a cell the last file lacks being `undefined`.
    const fields = new Set([...(l?.keys() ?? []), ...y.keys(), ...t.keys()]);
    for (const field of fields) {
      const values = [l?.get(field), y.get(field), t.get(field)] as const;
      const result = outcome(...values, sameValue);
      if (result === "same" && values[1] === values[0]) continue;
      const cell = `${row}\u0000${field}`;
      changes.push({
        kind: "cell",
        id: `cell:${file}:${cell}`,
        file,
        cell,
        last: values[0],
        yours: values[1],
        theirs: values[2],
        outcome: result,
      });
    }
  }
  return changes;
}

function blockChange(
  files: readonly StoredFile[],
  sides: ReadonlyMap<StoredFile, MergeSides>,
): MergeChange | undefined {
  const side = (key: keyof MergeSides) =>
    new Map(files.map((f) => [f, sides.get(f)?.[key] ?? new Map()]));
  const [last, yours, theirs] = [side("last"), side("yours"), side("file")];
  const same = (a: Map<StoredFile, Cells>, b: Map<StoredFile, Cells>) =>
    files.every((f) => sameCells(a.get(f) ?? new Map(), b.get(f) ?? new Map()));
  const result = outcome(last, yours, theirs, same);
  if (result === "same" && same(yours, last)) return undefined;
  return {
    kind: "block",
    id: `block:${files.join("+")}`,
    files,
    last,
    yours,
    theirs,
    outcome: result,
  };
}

/**
 * Merges each file sent against the last file loaded and the saved data. Keyed files
 * compare cell by cell, block files as a whole. When the number of levels differs on
 * any side, the thresholds and the anchors form one block; `anchors`, the saved ones,
 * stand on both sides when the thresholds are sent alone.
 */
export function mergeReferenceFiles(
  sent: ReadonlyMap<StoredFile, MergeSides>,
  anchors?: Pick<MergeSides, "last" | "yours">,
): Merge {
  const sides = new Map(sent);
  const thresholds = sent.get(FILES.standards);
  const levelsMoved =
    thresholds !== undefined &&
    new Set([thresholds.last, thresholds.yours, thresholds.file].map(levels))
      .size > 1;
  if (levelsMoved && !sides.has(FILES.percentileAnchors)) {
    // Not sent: the saved anchors stand on the file's side too.
    const saved = anchors ?? { last: new Map(), yours: new Map() };
    sides.set(FILES.percentileAnchors, { ...saved, file: saved.yours });
  }

  const changes: MergeChange[] = [];
  for (const [file, three] of sent) {
    if (levelsMoved && file === FILES.percentileAnchors) continue;
    if (levelsMoved && file === FILES.standards) {
      const change = blockChange(
        [FILES.standards, FILES.percentileAnchors],
        sides,
      );
      if (change) changes.push(change);
    } else if (isKeyedFile(file)) {
      changes.push(...keyedChanges(file, three));
    } else {
      const change = blockChange([file], sides);
      if (change) changes.push(change);
    }
  }
  return { sent: new Set(sent.keys()), sides, changes };
}

/** The side a change takes: the choice made for it, otherwise its automatic result. */
function sideOf(change: MergeChange, choices: ReadonlyMap<string, Side>) {
  const chosen = choices.get(change.id);
  if (chosen) return chosen;
  if (change.outcome === "file" || change.outcome === "same") return "file";
  if (change.outcome === "yours") return "yours";
  return undefined;
}

/** The result of applying a merge: the cells of each file, or the conflicts left. */
export type MergeResult =
  | { readonly ok: true; readonly files: ReadonlyMap<StoredFile, Cells> }
  | { readonly ok: false; readonly unresolved: readonly string[] };

/**
 * Builds each merged file from the automatic results and the choices, by change id.
 * Refused while a conflict has no side picked. A keyed file keeps the order of the file
 * sent, and each row only the saved data holds goes right after the row it followed there.
 */
export function applyMergeChoices(
  merge: Merge,
  choices: ReadonlyMap<string, Side> = new Map(),
): MergeResult {
  const unresolved = merge.changes
    .filter((c) => sideOf(c, choices) === undefined)
    .map((c) => c.id);
  if (unresolved.length > 0) return { ok: false, unresolved };

  const files = new Map<StoredFile, Cells>();
  for (const change of merge.changes) {
    if (change.kind !== "block") continue;
    const side = sideOf(change, choices) === "file" ? "theirs" : "yours";
    for (const file of change.files) {
      if (merge.sent.has(file)) {
        files.set(file, change[side].get(file) ?? new Map());
      }
    }
  }
  for (const [file, sides] of merge.sides) {
    if (files.has(file) || !merge.sent.has(file)) continue;
    files.set(
      file,
      isKeyedFile(file)
        ? keyedResult(file, sides, merge.changes, choices)
        : sides.yours,
    );
  }
  return { ok: true, files };
}

function keyedResult(
  file: StoredFile,
  sides: MergeSides,
  changes: readonly MergeChange[],
  choices: ReadonlyMap<string, Side>,
): Cells {
  const yours = rowsOf(sides.yours);
  const theirs = rowsOf(sides.file);
  const rowSide = new Map<string, Side | undefined>();
  const cellSide = new Map<string, Side | undefined>();
  for (const c of changes) {
    if (c.kind === "row" && c.file === file) {
      rowSide.set(c.row, sideOf(c, choices));
    }
    if (c.kind === "cell" && c.file === file) {
      cellSide.set(c.cell, sideOf(c, choices));
    }
  }

  /** The merged row, or undefined when it is not in the result. */
  const merged = (row: string): Row => {
    const [y, t] = [yours.get(row), theirs.get(row)];
    if (y === undefined || t === undefined) {
      // On one side only: its row change says whether it stays.
      return rowSide.get(row) === "yours" ? y : t;
    }
    const out = new Map<string, string | null>();
    for (const field of new Set([...t.keys(), ...y.keys()])) {
      const side = cellSide.get(`${row}\u0000${field}`) ?? "yours";
      const value = side === "file" ? t.get(field) : y.get(field);
      if (side === "file" ? t.has(field) : y.has(field)) {
        out.set(field, value ?? null);
      }
    }
    return out;
  };

  // The file's order first, then each row of the saved data only after the row it
  // followed there, or first when none of the rows before it is kept.
  const order = [...theirs.keys()].filter((r) => merged(r) !== undefined);
  let previous: string | undefined;
  for (const row of yours.keys()) {
    if (theirs.has(row)) {
      if (order.includes(row)) previous = row;
      continue;
    }
    if (merged(row) === undefined) continue;
    const at = previous === undefined ? 0 : order.indexOf(previous) + 1;
    order.splice(at, 0, row);
    previous = row;
  }

  const cells = new Map<string, string | null>();
  for (const row of order) {
    for (const [field, value] of merged(row) ?? []) {
      cells.set(`${row}\u0000${field}`, value);
    }
  }
  return cells;
}
