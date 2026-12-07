// Merges the reference files sent with the hand edits of the saved data: the merge to
// show in the window, then the texts to read again and the notes to keep once applied.
import type { Db } from "../db/client.ts";
import {
  loadedReferenceFiles,
  loadReferenceNotes,
  loadReferenceParts,
} from "../db/reference.ts";
import {
  cellsText,
  PART_FILES,
  partCells,
  sameCells,
  type Cells,
} from "../reference/cells.ts";
import { FILES, type StoredFile } from "../reference/enums.ts";
import {
  mergeLines,
  mergeReferenceFiles,
  type BlockLine,
  type Merge,
  type MergeSides,
  type Side,
} from "../reference/merge.ts";
import {
  diffNotes,
  undoNotes,
  type ReferenceNote,
} from "../reference/notes.ts";
import type { ReferenceParts } from "../reference/types.ts";

/** One file's saved data, and the last file loaded rebuilt from its notes. */
function savedSides(db: Db, saved: ReferenceParts, file: StoredFile) {
  const yours = partCells(file, saved);
  return { yours, last: undoNotes(file, yours, loadReferenceNotes(db, file)) };
}

/**
 * The merge of the files sent that were loaded before, or `undefined` when each file
 * sent is loaded for the first time and is saved as it is.
 */
export function planReferenceMerge(
  db: Db,
  accepted: ReferenceParts,
): Merge | undefined {
  const loaded = loadedReferenceFiles(db);
  const saved = loadReferenceParts(db);
  const sent = new Map<StoredFile, MergeSides>();
  for (const key of Object.keys(PART_FILES) as (keyof ReferenceParts)[]) {
    const file = PART_FILES[key];
    if (accepted[key] === undefined || !loaded.has(file)) continue;
    sent.set(file, {
      ...savedSides(db, saved, file),
      file: partCells(file, accepted),
    });
  }
  if (sent.size === 0) return undefined;
  return mergeReferenceFiles(
    sent,
    savedSides(db, saved, FILES.percentileAnchors),
  );
}

/** The texts sent, each merged file replaced by the text of its result. */
export function mergedTexts(
  texts: ReadonlyMap<string, string>,
  results: ReadonlyMap<StoredFile, Cells>,
): Map<string, string> {
  const out = new Map(texts);
  for (const [file, cells] of results) out.set(file, cellsText(file, cells));
  return out;
}

/**
 * The notes to save once a merge is applied: what the saved result keeps against each
 * merged file sent, so a hand edit kept stays noted. A file refused by the check after
 * "Apply" keeps its data and its notes, so it gets none here.
 */
export function mergedNotes(
  merge: Merge,
  saved: ReferenceParts,
): ReferenceNote[] {
  const kept = new Set(
    (Object.keys(PART_FILES) as (keyof ReferenceParts)[])
      .filter((key) => saved[key] !== undefined)
      .map((key) => PART_FILES[key]),
  );
  return [...merge.sent]
    .filter((file) => kept.has(file))
    .flatMap((file) =>
      diffNotes(
        file,
        merge.sides.get(file)?.file ?? new Map(),
        partCells(file, saved),
      ),
    );
}

/** The form field of a change's switch: ids hold NUL characters, which HTML drops. */
export const pickName = (changeId: string) =>
  `pick:${encodeURIComponent(changeId)}`;

/** The form field of one line of a block picked line by line. */
export const lineName = (changeId: string, lineId: string) =>
  `line:${encodeURIComponent(changeId)}|${encodeURIComponent(lineId)}`;

const sameLine = (a: Cells | undefined, b: Cells | undefined) =>
  a === undefined || b === undefined ? a === b : sameCells(a, b);

/** The side a line takes when nothing is overturned, as a change: `undefined` for a conflict. */
export function linePreset(line: BlockLine): Side | undefined {
  if (sameLine(line.yours, line.theirs) || sameLine(line.yours, line.last)) {
    return "file";
  }
  if (sameLine(line.theirs, line.last)) return "yours";
  return undefined;
}

const isSide = (value: string | undefined): value is Side =>
  value === "file" || value === "yours";

/**
 * The switches of the merge form: the side picked for each change, and for each block
 * picked « ligne par ligne » the side of each line, by line id.
 */
export function parseMergePicks(
  fields: ReadonlyMap<string, string>,
  merge: Merge,
): {
  choices: Map<string, Side>;
  lines: Map<string, Map<string, Side>>;
} {
  const choices = new Map<string, Side>();
  const lines = new Map<string, Map<string, Side>>();
  for (const change of merge.changes) {
    const value = fields.get(pickName(change.id));
    if (isSide(value)) choices.set(change.id, value);
    if (value !== "lines") continue;
    const picks = new Map<string, Side>();
    for (const line of mergeLines(change) ?? []) {
      const side = fields.get(lineName(change.id, line.id));
      if (isSide(side)) picks.set(line.id, side);
    }
    lines.set(change.id, picks);
  }
  return { choices, lines };
}
