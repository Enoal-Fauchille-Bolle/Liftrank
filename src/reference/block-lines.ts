import { cellId, cellPlace, type Cells } from "./cells.ts";
import { FILES, type StoredFile } from "./enums.ts";

/** The side picked for a line or a change: the file sent, or the saved data. */
export type Side = "file" | "yours";

/** One line of a block file, as each side holds it; a side without it has none. */
export interface BlockLine {
  /** Unique in its block: the line's content, position or rank. */
  readonly id: string;
  readonly last?: Cells;
  readonly yours?: Cells;
  readonly theirs?: Cells;
  /** A line one side must fill: an anchor, the ceiling, the top rank, a level both sides hold. */
  readonly required: boolean;
}

/** The lines of a block, with the orders that place them in the result. */
interface LineSet {
  readonly lines: ReadonlyMap<string, BlockLine>;
  /** Lines with no place of their own (ceiling, top, emblems of no rank), before and after. */
  readonly head: readonly string[];
  readonly tail: readonly string[];
  /** Lines with a place, in the order of the file sent and of the saved data. */
  readonly theirs: readonly string[];
  readonly yours: readonly string[];
}

/**
 * The file's order of the keys kept, each key only the saved data holds going right
 * after the key it followed there, or first when none of the keys before it is kept.
 */
export function mergedOrder(
  theirs: readonly string[],
  yours: readonly string[],
  kept: (key: string) => boolean,
): string[] {
  const inTheirs = new Set(theirs);
  const order = theirs.filter(kept);
  let previous: string | undefined;
  for (const key of yours) {
    if (inTheirs.has(key)) {
      if (order.includes(key)) previous = key;
      continue;
    }
    if (!kept(key)) continue;
    const at = previous === undefined ? 0 : order.indexOf(previous) + 1;
    order.splice(at, 0, key);
    previous = key;
  }
  return order;
}

/** The cells of `cells` grouped by `group`, in their order; `undefined` skips a cell. */
function groupBy(cells: Cells, group: (id: string) => string | undefined) {
  const out = new Map<string, Map<string, string | null>>();
  for (const [id, value] of cells) {
    const key = group(id);
    if (key === undefined) continue;
    const cells = out.get(key) ?? new Map<string, string | null>();
    cells.set(id, value);
    out.set(key, cells);
  }
  return out;
}

const byPosition = (a: [string, unknown], b: [string, unknown]) =>
  Number(a[0]) - Number(b[0]);

/** Load rules by content, a repeated rule numbered by its occurrence. */
function ruleLines(cells: Cells) {
  const rows = [...groupBy(cells, (id) => cellPlace(id).rowKey)].sort(
    byPosition,
  );
  const seen = new Map<string, number>();
  const lines = new Map<string, Cells>();
  for (const [, row] of rows) {
    const content = [...row]
      .map(([id, value]) => [cellPlace(id).field, value ?? ""])
      .sort(([a = ""], [b = ""]) => a.localeCompare(b))
      .map(([field, value]) => `${String(field)}=${String(value)}`)
      .join("\u0001");
    const n = seen.get(content) ?? 0;
    seen.set(content, n + 1);
    lines.set(`${content}#${String(n)}`, row);
  }
  return lines;
}

/** Anchors by position. */
const anchorLines = (cells: Cells) =>
  new Map(
    [...groupBy(cells, (id) => `anchor:${cellPlace(id).rowKey}`)].sort(
      ([a], [b]) => Number(a.slice(7)) - Number(b.slice(7)),
    ),
  );

const EMBLEMS = new Set(["colors", "dots", "families"]);

/**
 * A scale by rank (percentile scale) or by level (level scale), each line holding the
 * emblems of its ranks; emblems of no rank are lines of their own.
 */
function scaleLines(cells: Cells) {
  const emblems = groupBy(cells, (id) => {
    const place = cellPlace(id);
    return EMBLEMS.has(place.rowKey) ? place.rowKey2 : undefined;
  });
  const used = new Set<string>();
  const withEmblems = (line: Map<string, string | null>, names: string[]) => {
    for (const name of names) {
      if (used.has(name)) continue;
      used.add(name);
      for (const [id, value] of emblems.get(name) ?? []) line.set(id, value);
    }
    return line;
  };

  const placed = new Map<string, Cells>();
  const ranks = [
    ...groupBy(cells, (id) => {
      const place = cellPlace(id);
      return place.rowKey === "ranks" ? place.rowKey2 : undefined;
    }),
  ].sort(byPosition);
  for (const [i, rank] of ranks) {
    const name = rank.get(cellId("ranks", i, "name")) ?? "";
    placed.set(`rank:${name}`, withEmblems(rank, [name]));
  }
  const levels = [
    ...groupBy(cells, (id) => {
      const place = cellPlace(id);
      return place.rowKey === "levels" ? place.rowKey2 : undefined;
    }),
  ].sort(byPosition);
  for (const [l, level] of levels) {
    const names = [...level.values()].map((v) => v ?? "");
    placed.set(`level:${l}`, withEmblems(level, names));
  }

  const head = new Map<string, Cells>();
  const tail = new Map<string, Cells>();
  const ceiling = cellId("ceiling", "", "");
  if (cells.has(ceiling)) {
    head.set("ceiling", new Map([[ceiling, cells.get(ceiling) ?? null]]));
  }
  const top = cellId("top", "", "");
  if (cells.has(top)) {
    const name = cells.get(top) ?? "";
    tail.set("top", withEmblems(new Map([[top, name]]), [name]));
  }
  for (const [name, line] of emblems) {
    if (!used.has(name)) tail.set(`emblem:${name}`, line);
  }
  return { placed, head, tail };
}

/**
 * The lines of one block file, or `undefined` when it offers none: anchors of a
 * different length, or scales of a different basis.
 */
function lineSet(
  file: StoredFile,
  last: Cells,
  yours: Cells,
  theirs: Cells,
): LineSet | undefined {
  type Split = {
    placed: Map<string, Cells>;
    head: Map<string, Cells>;
    tail: Map<string, Cells>;
  };
  let split: (cells: Cells) => Split;
  let required: (id: string, both: boolean) => boolean;
  switch (file) {
    case FILES.loadRules:
      split = (cells) => ({
        placed: ruleLines(cells),
        head: new Map(),
        tail: new Map(),
      });
      required = () => false;
      break;
    case FILES.percentileAnchors:
      if (anchorLines(yours).size !== anchorLines(theirs).size)
        return undefined;
      split = (cells) => ({
        placed: anchorLines(cells),
        head: new Map(),
        tail: new Map(),
      });
      required = () => true;
      break;
    case FILES.scale: {
      const basis = cellId("basis", "", "");
      if (yours.get(basis) !== theirs.get(basis)) return undefined;
      split = scaleLines;
      required = (id, both) =>
        id === "ceiling" || id === "top" || (both && id.startsWith("level:"));
      break;
    }
    default:
      return undefined;
  }

  const [l, y, t] = [split(last), split(yours), split(theirs)];
  const lines = new Map<string, BlockLine>();
  const add = (id: string, pick: (s: Split) => Map<string, Cells>) => {
    if (lines.has(id)) return;
    const [ll, ly, ty] = [pick(l).get(id), pick(y).get(id), pick(t).get(id)];
    lines.set(id, {
      id,
      ...(ll && { last: ll }),
      ...(ly && { yours: ly }),
      ...(ty && { theirs: ty }),
      required: required(id, ly !== undefined && ty !== undefined),
    });
  };
  const ids = (pick: (s: Split) => Map<string, Cells>) => {
    const all = [...pick(t).keys(), ...pick(y).keys()];
    for (const id of all) add(id, pick);
    return [...new Set(all)];
  };
  return {
    lines,
    head: ids((s) => s.head),
    tail: ids((s) => s.tail),
    theirs: [...t.placed.keys()].map((id) => (add(id, (s) => s.placed), id)),
    yours: [...y.placed.keys()].map((id) => (add(id, (s) => s.placed), id)),
  };
}

/** The lines of a block file to pick from, in the order shown, or `undefined`. */
export function blockLines(
  file: StoredFile,
  last: Cells,
  yours: Cells,
  theirs: Cells,
): readonly BlockLine[] | undefined {
  const set = lineSet(file, last, yours, theirs);
  if (!set) return undefined;
  const placed = mergedOrder(set.theirs, set.yours, () => true);
  return [...set.head, ...placed, ...set.tail].map((id) => {
    const line = set.lines.get(id);
    if (!line) throw new Error(`no line ${id}`);
    return line;
  });
}

/** The cell `id` moved to place `n`: the row of a load rule or anchor, a rank or level. */
function renumber(file: StoredFile, id: string, n: number) {
  const { rowKey, rowKey2, field } = cellPlace(id);
  if (file !== FILES.scale) return cellId(String(n), rowKey2, field);
  if (rowKey === "ranks" || rowKey === "levels") {
    return cellId(rowKey, String(n), field);
  }
  return id;
}

const SECTIONS = [
  "basis",
  "ceiling",
  "ranks",
  "levels",
  "top",
  "colors",
  "dots",
  "families",
];

/** The result of a block built from the lines picked, or the required lines left empty. */
export type BlockResult =
  | { readonly ok: true; readonly cells: Cells }
  | { readonly ok: false; readonly unresolved: readonly string[] };

/**
 * Builds a block file from the side picked for each line; a line with no side picked is
 * left out. `undefined` when the block offers no lines.
 */
export function pickBlockLines(
  file: StoredFile,
  sides: { last: Cells; yours: Cells; theirs: Cells },
  picks: ReadonlyMap<string, Side>,
): BlockResult | undefined {
  const set = lineSet(file, sides.last, sides.yours, sides.theirs);
  if (!set) return undefined;
  const chosen = (id: string) => {
    const line = set.lines.get(id);
    const side = picks.get(id);
    return side === "file"
      ? line?.theirs
      : side === "yours"
        ? line?.yours
        : undefined;
  };
  const unresolved = [...set.lines.values()]
    .filter((line) => line.required && chosen(line.id) === undefined)
    .map((line) => line.id);
  if (unresolved.length > 0) return { ok: false, unresolved };

  const out: [string, string | null][] = [];
  const basis = cellId("basis", "", "");
  if (file === FILES.scale && sides.yours.has(basis)) {
    out.push([basis, sides.yours.get(basis) ?? null]);
  }
  for (const id of set.head) out.push(...(chosen(id) ?? []));
  const placed = mergedOrder(
    set.theirs,
    set.yours,
    (id) => chosen(id) !== undefined,
  );
  placed.forEach((id, n) => {
    for (const [cell, value] of chosen(id) ?? []) {
      const emblem = EMBLEMS.has(cellPlace(cell).rowKey);
      out.push([emblem ? cell : renumber(file, cell, n), value]);
    }
  });
  for (const id of set.tail) out.push(...(chosen(id) ?? []));
  if (file === FILES.scale) {
    const rank = (cell: string) => SECTIONS.indexOf(cellPlace(cell).rowKey);
    out.sort((a, b) => rank(a[0]) - rank(b[0]));
  }
  return { ok: true, cells: new Map(out) };
}
