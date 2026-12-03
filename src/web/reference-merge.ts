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
  type Cells,
} from "../reference/cells.ts";
import { FILES, type StoredFile } from "../reference/enums.ts";
import {
  mergeReferenceFiles,
  type Merge,
  type MergeSides,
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
 * merged file sent, so a hand edit kept stays noted.
 */
export function mergedNotes(
  merge: Merge,
  saved: ReferenceParts,
): ReferenceNote[] {
  return [...merge.sent].flatMap((file) =>
    diffNotes(
      file,
      merge.sides.get(file)?.file ?? new Map(),
      partCells(file, saved),
    ),
  );
}
