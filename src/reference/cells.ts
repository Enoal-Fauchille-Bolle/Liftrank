import type { DatedBodyweight, RankScale } from "../ranking/index.ts";
import { FILES, type StoredFile } from "./enums.ts";
import {
  emptyWeightColumns,
  exerciseColumns,
  exerciseNameColumns,
  loadRuleColumns,
} from "./schemas.ts";
import type { RankEmblem, ReferenceParts } from "./types.ts";

/** The part of the reference data each stored file holds. */
export const PART_FILES = {
  exercises: FILES.exercises,
  exerciseNames: FILES.exerciseNames,
  loadRules: FILES.loadRules,
  emptyWeights: FILES.emptyWeights,
  standards: FILES.standards,
  percentileAnchors: FILES.percentileAnchors,
  scale: FILES.scale,
} as const satisfies Record<keyof ReferenceParts, StoredFile>;

/**
 * The text cells of one file, by cell id (see `cellId`), each written exactly as the
 * file would write it. `null` stands for a JSON null. A keyed file lists its rows in
 * the file's order; a block file locates each value by position, so order is in the ids.
 */
export type Cells = ReadonlyMap<string, string | null>;

/** Where a cell sits, as a note of a hand edit locates it. */
export interface CellPlace {
  readonly rowKey: string;
  readonly rowKey2: string;
  readonly field: string;
}

const SEP = "\u0000";

/** One id per cell; names never hold the null character, so ids never collide. */
export function cellId(rowKey: string, rowKey2: string, field: string) {
  return [rowKey, rowKey2, field].join(SEP);
}

export function cellPlace(id: string): CellPlace {
  const [rowKey = "", rowKey2 = "", field = ""] = id.split(SEP);
  return { rowKey, rowKey2, field };
}

/** The id of the row a cell belongs to: its key without its field. */
export function rowId(id: string) {
  const { rowKey, rowKey2 } = cellPlace(id);
  return rowKey + SEP + rowKey2;
}

/** The files whose rows are matched by key in a merge, with their key columns. */
export const KEYED_FILES = {
  [FILES.exercises]: ["name"],
  [FILES.exerciseNames]: ["source", "name"],
  [FILES.emptyWeights]: ["equipment"],
  [FILES.standards]: ["standard", "bodyweight"],
} as const satisfies Partial<Record<StoredFile, readonly string[]>>;

export type KeyedFile = keyof typeof KEYED_FILES;

export function isKeyedFile(file: StoredFile): file is KeyedFile {
  return file in KEYED_FILES;
}

/**
 * A number as the CSV reader accepts it: digits, an optional minus sign and decimal
 * part, never an exponent. `String(0.0000001)` gives `1e-7`, which the reader refuses.
 */
export function plainNumber(n: number): string {
  const text = String(n);
  const match = /^(-?)(\d)(?:\.(\d+))?e([+-]\d+)$/.exec(text);
  if (!match) return text;
  const [, sign = "", first = "", rest = "", exponent = "0"] = match;
  const digits = first + rest;
  const point = 1 + Number(exponent);
  if (point <= 0) return `${sign}0.${"0".repeat(-point)}${digits}`;
  if (point >= digits.length) {
    return sign + digits + "0".repeat(point - digits.length);
  }
  return `${sign}${digits.slice(0, point)}.${digits.slice(point)}`;
}

/** The cells of one file's saved data; empty when the file is not loaded. */
export function partCells(file: StoredFile, parts: ReferenceParts): Cells {
  const cells = new Map<string, string | null>();
  const row = (k1: string, k2: string, values: Record<string, string>) => {
    for (const [field, value] of Object.entries(values)) {
      cells.set(cellId(k1, k2, field), value);
    }
  };
  switch (file) {
    case FILES.exercises:
      for (const e of parts.exercises?.values() ?? []) {
        row(e.name, "", {
          muscle: e.muscle,
          standard: e.standard,
          measure: e.measure ?? "",
          mapping: e.mapping,
        });
      }
      break;
    case FILES.exerciseNames:
      for (const n of parts.exerciseNames ?? []) {
        row(n.source, n.name, { exercise: n.exercise });
      }
      break;
    case FILES.emptyWeights:
      for (const [equipment, weight] of parts.emptyWeights ?? []) {
        row(equipment, "", { weight_kg: plainNumber(weight) });
      }
      break;
    case FILES.standards:
      for (const [standard, rows] of parts.standards ?? []) {
        for (const r of rows) {
          row(
            standard,
            plainNumber(r.bodyweight),
            Object.fromEntries(
              r.thresholds.map((v, i) => [
                `level_${String(i + 1)}`,
                plainNumber(v),
              ]),
            ),
          );
        }
      }
      break;
    case FILES.loadRules:
      (parts.loadRules ?? []).forEach((r, i) => {
        row(String(i), "", {
          exercise: r.exercise,
          from: r.from,
          until: r.until ?? "",
          entry: r.entry.kind,
          equipment:
            r.entry.kind === "add_empty_weight" ? r.entry.equipment : "",
          comment:
            r.entry.kind === "not_comparable" ? (r.entry.comment ?? "") : "",
        });
      });
      break;
    case FILES.percentileAnchors:
      (parts.percentileAnchors ?? []).forEach((value, i) => {
        cells.set(cellId(String(i), "", ""), plainNumber(value));
      });
      break;
    case FILES.scale:
      if (parts.scale) scaleCells(parts.scale, cells);
      break;
  }
  return cells;
}

function scaleCells(
  {
    scale,
    emblems,
  }: { scale: RankScale; emblems: ReadonlyMap<string, RankEmblem> },
  cells: Map<string, string | null>,
) {
  cells.set(cellId("basis", "", ""), scale.basis);
  if (scale.basis === "percentile") {
    cells.set(
      cellId("ceiling", "", ""),
      scale.ceiling === null ? null : plainNumber(scale.ceiling),
    );
    scale.ranks.forEach((r, i) => {
      cells.set(cellId("ranks", String(i), "name"), r.name);
      cells.set(cellId("ranks", String(i), "share"), plainNumber(r.share));
    });
  } else {
    scale.levels.forEach((level, l) => {
      level.divisions.forEach((name, d) => {
        cells.set(cellId("levels", String(l), String(d)), name);
      });
    });
    cells.set(cellId("top", "", ""), scale.top);
  }
  for (const [name, e] of emblems) {
    if (e.color !== null) cells.set(cellId("colors", name, ""), e.color);
  }
  for (const [name, e] of emblems) {
    if (e.dots !== null)
      cells.set(cellId("dots", name, ""), plainNumber(e.dots));
  }
  for (const [name, e] of emblems) {
    if (e.family !== null) cells.set(cellId("families", name, ""), e.family);
  }
}

/** The rows of a table-shaped file, in the order of the cells, each by column. */
function tableRows(file: StoredFile, cells: Cells) {
  const keys: readonly string[] = isKeyedFile(file) ? KEYED_FILES[file] : [];
  const rows = new Map<string, Record<string, string>>();
  for (const [id, value] of cells) {
    const { rowKey, rowKey2, field } = cellPlace(id);
    const key = rowId(id);
    let row = rows.get(key);
    if (!row) {
      row = {};
      const [first, second] = keys;
      if (first !== undefined) row[first] = rowKey;
      if (second !== undefined) row[second] = rowKey2;
      rows.set(key, row);
    }
    row[field] = value ?? "";
  }
  // Load rules have no key: their position, in `rowKey`, orders them.
  return file === FILES.loadRules
    ? [...rows]
        .sort(
          ([a], [b]) =>
            Number(cellPlace(a).rowKey) - Number(cellPlace(b).rowKey),
        )
        .map(([, row]) => row)
    : [...rows.values()];
}

/** Whether two files hold the same cells with the same values, in any order. */
export function sameCells(a: Cells, b: Cells) {
  if (a.size !== b.size) return false;
  for (const [id, value] of a) {
    if (!b.has(id) || b.get(id) !== value) return false;
  }
  return true;
}

function csvCell(value: string) {
  return /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

function csvText(
  columns: readonly string[],
  rows: readonly Record<string, string>[],
) {
  const lines = [columns, ...rows.map((r) => columns.map((c) => r[c] ?? ""))];
  return lines.map((cells) => cells.map(csvCell).join(",")).join("\n") + "\n";
}

const LEVEL = /^level_(\d+)$/;

/** The text of a file from its cells, in the format the app loads. */
export function cellsText(file: StoredFile, cells: Cells): string {
  switch (file) {
    case FILES.exercises:
      return csvText(exerciseColumns, tableRows(file, cells));
    case FILES.exerciseNames:
      return csvText(exerciseNameColumns, tableRows(file, cells));
    case FILES.emptyWeights:
      return csvText(emptyWeightColumns, tableRows(file, cells));
    case FILES.loadRules:
      return csvText(loadRuleColumns, tableRows(file, cells));
    case FILES.standards: {
      const rows = tableRows(file, cells);
      // Rows of one file share their levels, so the highest one numbers the columns.
      let levels = 0;
      for (const id of cells.keys()) {
        const n = Number(LEVEL.exec(cellPlace(id).field)?.[1] ?? 0);
        levels = Math.max(levels, n);
      }
      return csvText(
        [
          "standard",
          "bodyweight",
          ...Array.from({ length: levels }, (_, i) => `level_${String(i + 1)}`),
        ],
        rows,
      );
    }
    case FILES.percentileAnchors:
      return `[${[...byPosition(cells, "")].map(([, v]) => v ?? "null").join(", ")}]\n`;
    case FILES.scale:
      return `${JSON.stringify(scaleJson(cells), null, 2)}\n`;
  }
}

/** The text of `profile.json`, in the format the app loads. */
export function profileText(weights: readonly DatedBodyweight[]): string {
  const bodyweights = weights.map(({ date, bodyweight }) => ({
    date,
    bodyweight,
  }));
  return `${JSON.stringify({ bodyweights }, null, 2)}\n`;
}

/** The values of a list whose position is in `rowKey` (or in `rowKey2` under `section`). */
function byPosition(cells: Cells, section: string, field?: string) {
  const found: [number, string | null][] = [];
  for (const [id, value] of cells) {
    const place = cellPlace(id);
    if (section === "") {
      if (place.rowKey2 === "" && place.field === "" && place.rowKey !== "") {
        found.push([Number(place.rowKey), value]);
      }
    } else if (place.rowKey === section && place.field === field) {
      found.push([Number(place.rowKey2), value]);
    }
  }
  return found.sort((a, b) => a[0] - b[0]);
}

function scaleJson(cells: Cells) {
  const get = (rowKey: string) => cells.get(cellId(rowKey, "", ""));
  const number = (value: string | null | undefined) =>
    value === null || value === undefined ? null : Number(value);
  const map = (section: string, read: (v: string) => unknown) => {
    const entries: [string, unknown][] = [];
    for (const [id, value] of cells) {
      const place = cellPlace(id);
      if (place.rowKey === section && value !== null) {
        entries.push([place.rowKey2, read(value)]);
      }
    }
    return entries.length > 0 ? Object.fromEntries(entries) : undefined;
  };
  const emblems = {
    colors: map("colors", (v) => v),
    dots: map("dots", Number),
    families: map("families", (v) => v),
  };
  if (get("basis") === "percentile") {
    const shares = new Map(byPosition(cells, "ranks", "share"));
    return {
      basis: "percentile",
      ceiling: number(get("ceiling")),
      ranks: byPosition(cells, "ranks", "name").map(([i, name]) => ({
        name,
        share: number(shares.get(i)),
      })),
      ...emblems,
    };
  }
  const levels: string[][] = [];
  for (const [id, value] of cells) {
    const place = cellPlace(id);
    if (place.rowKey !== "levels") continue;
    const level = (levels[Number(place.rowKey2)] ??= []);
    level[Number(place.field)] = value ?? "";
  }
  return {
    basis: get("basis") ?? "level",
    levels: levels.map((divisions) => ({ divisions })),
    top: get("top") ?? "",
    ...emblems,
  };
}
