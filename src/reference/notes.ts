import {
  cellId,
  cellPlace,
  isKeyedFile,
  rowId,
  sameCells,
  type Cells,
} from "./cells.ts";
import type { NOTE_KINDS, StoredFile } from "./enums.ts";

/** One row of `reference_notes`: what a hand edit changed from the last file loaded. */
export interface ReferenceNote {
  readonly file: StoredFile;
  readonly rowKey: string;
  readonly rowKey2: string;
  readonly field: string;
  readonly kind: (typeof NOTE_KINDS)[number];
  /** The value in the last file; `null` for a cell it did not hold, or a JSON null. */
  readonly original: string | null;
}

/** The cells of a keyed file grouped by row, in their order. */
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

/**
 * The notes that tell `current` from `last`, the last file loaded. A cell changed keeps
 * its value in the last file, a cell set back has no note, a renamed key is a deleted row
 * plus an added row, and a block file changed in any way keeps its whole last content.
 */
export function diffNotes(
  file: StoredFile,
  last: Cells,
  current: Cells,
): ReferenceNote[] {
  const note = (
    id: string,
    kind: ReferenceNote["kind"],
    original: string | null,
  ): ReferenceNote => ({ file, ...cellPlace(id), kind, original });

  if (!isKeyedFile(file)) {
    if (sameCells(last, current)) return [];
    return [
      note(cellId("", "", ""), "block", null),
      ...[...last].map(([id, value]) => note(id, "block", value)),
    ];
  }

  const notes: ReferenceNote[] = [];
  const lastRows = rowsOf(last);
  const currentRows = rowsOf(current);
  for (const [row, cells] of lastRows) {
    const now = currentRows.get(row);
    if (!now) {
      for (const [field, value] of cells) {
        notes.push(note(row + "\u0000" + field, "deleted", value));
      }
      continue;
    }
    for (const field of new Set([...cells.keys(), ...now.keys()])) {
      const before = cells.get(field);
      if (before !== now.get(field)) {
        notes.push(note(row + "\u0000" + field, "changed", before ?? null));
      }
    }
  }
  for (const row of currentRows.keys()) {
    if (!lastRows.has(row)) notes.push(note(row + "\u0000", "added", null));
  }
  return notes;
}

/** Rebuilds the last file loaded from the current cells and the notes of one file. */
export function undoNotes(
  file: StoredFile,
  current: Cells,
  notes: readonly ReferenceNote[],
): Cells {
  const id = (n: ReferenceNote) => cellId(n.rowKey, n.rowKey2, n.field);

  if (!isKeyedFile(file)) {
    const block = notes.filter((n) => n.kind === "block");
    // No marker: the block was never edited by hand.
    if (!block.some((n) => id(n) === cellId("", "", ""))) return current;
    return new Map(
      block
        .filter((n) => id(n) !== cellId("", "", ""))
        .map((n) => [id(n), n.original]),
    );
  }

  const added = new Set(
    notes
      .filter((n) => n.kind === "added")
      .map((n) => cellId(n.rowKey, n.rowKey2, "")),
  );
  const last = new Map(
    [...current].filter(([cell]) => !added.has(rowId(cell) + "\u0000")),
  );
  for (const n of notes) {
    if (n.kind === "changed" && n.original === null) last.delete(id(n));
    else if (n.kind === "changed" || n.kind === "deleted") {
      last.set(id(n), n.original);
    }
  }
  return last;
}
