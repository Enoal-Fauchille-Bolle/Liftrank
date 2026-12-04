import { and, asc, count, eq, inArray, sql } from "drizzle-orm";
import type { DatedBodyweight, RankScale } from "../ranking/index.ts";
import { PART_FILES, partCells } from "../reference/cells.ts";
import { FILES, REQUIRED_FILES, type StoredFile } from "../reference/enums.ts";
import {
  diffNotes,
  undoNotes,
  type ReferenceNote,
} from "../reference/notes.ts";
import type {
  RankEmblem,
  ReferenceData,
  ReferenceParts,
} from "../reference/types.ts";
import { loadBodyweights, mergeBodyweights } from "./bodyweights.ts";
import type { Db } from "./client.ts";
import { dropStalePendingLevel } from "./pending-level.ts";
import * as t from "./schema.ts";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

// Keeps a single INSERT well under SQLite's limit on bound variables.
const CHUNK = 500;

function chunks<T>(items: readonly T[]) {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += CHUNK) {
    out.push(items.slice(i, i + CHUNK));
  }
  return out;
}

/** The optional files a person can remove from the Data page. */
export type RemovableFile =
  | typeof FILES.exerciseNames
  | typeof FILES.standards
  | typeof FILES.percentileAnchors;

/**
 * Replaces every reference table with `parts`, and records which files they come
 * from. Each table is written whole, in the order of its file, so the rows come back
 * in that order.
 */
function writeParts(tx: Tx, parts: ReferenceParts): void {
  // Children first, because of the foreign keys.
  tx.delete(t.standardThresholds).run();
  tx.delete(t.standards).run();
  tx.delete(t.exerciseNames).run();
  tx.delete(t.loadRules).run();
  tx.delete(t.exercises).run();
  tx.delete(t.emptyWeights).run();
  tx.delete(t.percentileAnchors).run();
  tx.delete(t.rankEmblems).run();
  tx.delete(t.scaleRanks).run();
  tx.delete(t.scaleDivisions).run();
  tx.delete(t.rankScale).run();
  tx.delete(t.referenceFiles).run();

  for (const rows of chunks([...(parts.exercises?.values() ?? [])])) {
    tx.insert(t.exercises).values(rows).run();
  }
  for (const rows of chunks([...(parts.exerciseNames ?? [])])) {
    tx.insert(t.exerciseNames).values(rows).run();
  }
  for (const rows of chunks(
    (parts.loadRules ?? []).map((r) => ({
      exercise: r.exercise,
      fromDate: r.from,
      untilDate: r.until,
      kind: r.entry.kind,
      equipment: r.entry.kind === "add_empty_weight" ? r.entry.equipment : null,
      comment: r.entry.kind === "not_comparable" ? r.entry.comment : null,
    })),
  )) {
    tx.insert(t.loadRules).values(rows).run();
  }
  for (const rows of chunks(
    [...(parts.emptyWeights ?? [])].map(([equipment, weightKg]) => ({
      equipment,
      weightKg,
    })),
  )) {
    tx.insert(t.emptyWeights).values(rows).run();
  }

  const standards: NonNullable<ReferenceParts["standards"]> =
    parts.standards ?? new Map();
  for (const rows of chunks([...standards.keys()].map((key) => ({ key })))) {
    tx.insert(t.standards).values(rows).run();
  }
  const thresholds = [...standards].flatMap(([standard, rows]) =>
    rows.flatMap((row) =>
      row.thresholds.map((value, i) => ({
        standard,
        bodyweight: row.bodyweight,
        level: i + 1,
        value,
      })),
    ),
  );
  for (const rows of chunks(thresholds)) {
    tx.insert(t.standardThresholds).values(rows).run();
  }
  for (const rows of chunks(
    (parts.percentileAnchors ?? []).map((percentile, position) => ({
      position,
      percentile,
    })),
  )) {
    tx.insert(t.percentileAnchors).values(rows).run();
  }

  if (parts.scale) {
    const { scale, emblems } = parts.scale;
    tx.insert(t.rankScale)
      .values({
        id: 1,
        basis: scale.basis,
        ceiling: scale.basis === "percentile" ? scale.ceiling : null,
        top: scale.basis === "level" ? scale.top : null,
      })
      .run();
    if (scale.basis === "percentile") {
      tx.insert(t.scaleRanks)
        .values(scale.ranks.map((r, position) => ({ position, ...r })))
        .run();
    } else {
      const divisions = scale.levels.flatMap((level, i) =>
        level.divisions.map((name, position) => ({ level: i, position, name })),
      );
      tx.insert(t.scaleDivisions).values(divisions).run();
    }
    const rows = [...emblems].map(([name, e]) => ({ name, ...e }));
    if (rows.length > 0) tx.insert(t.rankEmblems).values(rows).run();
  }

  const files = (Object.keys(PART_FILES) as (keyof ReferenceParts)[])
    .filter((key) => parts[key] !== undefined)
    .map((key) => ({ file: PART_FILES[key] }));
  if (files.length > 0) tx.insert(t.referenceFiles).values(files).run();
}

/**
 * Replaces every reference table with `data`, all or nothing: a folder holds every
 * file, so a reload never merges with what was stored before, except for body
 * weights: the site records them too, so the file's weights are merged by date. An
 * optional file without rows counts as absent. Returns the number of a pending level
 * dropped because the number of levels changed, or undefined.
 */
export function saveReferenceData(
  db: Db,
  data: ReferenceData,
): number | undefined {
  return db.transaction((tx) => {
    writeParts(tx, {
      exercises: data.exercises,
      loadRules: data.loadRules,
      emptyWeights: data.emptyWeights,
      scale: { scale: data.scale, emblems: data.emblems },
      ...(data.exerciseNames.length > 0
        ? { exerciseNames: data.exerciseNames }
        : {}),
      ...(data.percentileAnchors.length > 0
        ? {
            standards: data.standards,
            percentileAnchors: data.percentileAnchors,
          }
        : {}),
    });
    clearNotes(tx);
    mergeBodyweights(tx, data.bodyweights);
    return dropStalePendingLevel(tx);
  });
}

/** Clears the notes of hand edits of some files, or of every file. */
function clearNotes(tx: Tx, files?: readonly StoredFile[]): void {
  if (files === undefined) tx.delete(t.referenceNotes).run();
  else if (files.length > 0) {
    tx.delete(t.referenceNotes)
      .where(inArray(t.referenceNotes.file, [...files]))
      .run();
  }
}

/**
 * Saves the parts of the files sent over the saved ones, all or nothing: a part left
 * out keeps its saved data. The weights of `profile.json` are merged by date. A file
 * loaded becomes the new last file, so the notes of its hand edits go; `notes`, those
 * of a merge that kept hand edits against the file, take their place. Returns the
 * number of a pending level dropped because the number of levels changed, or undefined.
 */
export function saveReferenceParts(
  db: Db,
  parts: ReferenceParts,
  bodyweights: readonly DatedBodyweight[] = [],
  notes: readonly ReferenceNote[] = [],
): number | undefined {
  return db.transaction((tx) => {
    writeParts(tx, { ...loadReferenceParts(tx), ...parts });
    clearNotes(
      tx,
      (Object.keys(PART_FILES) as (keyof ReferenceParts)[])
        .filter((key) => parts[key] !== undefined)
        .map((key) => PART_FILES[key]),
    );
    for (const chunk of chunks(notes)) {
      tx.insert(t.referenceNotes).values(chunk).run();
    }
    mergeBodyweights(tx, bodyweights);
    return dropStalePendingLevel(tx);
  });
}

/**
 * Saves a hand edit: `parts` replace the saved data of their files, and the notes of
 * those files become the difference between the last file loaded (rebuilt from the
 * saved data and its notes) and the new data. `exercise` renames an exercise's mark
 * along with the data, and `also` writes other tables in the same transaction, all or
 * nothing.
 */
export function saveHandEdit(
  db: Db,
  parts: ReferenceParts,
  exercise?: { readonly from: string; readonly to: string },
  also?: (tx: Tx) => void,
): void {
  db.transaction((tx) => {
    const saved = loadReferenceParts(tx);
    const next = { ...saved, ...parts };
    const files = (Object.keys(PART_FILES) as (keyof ReferenceParts)[])
      .filter((key) => parts[key] !== undefined)
      .map((key) => PART_FILES[key]);
    const notes = files.flatMap((file) =>
      diffNotes(
        file,
        undoNotes(file, partCells(file, saved), loadReferenceNotes(tx, file)),
        partCells(file, next),
      ),
    );
    writeParts(tx, next);
    clearNotes(tx, files);
    for (const chunk of chunks(notes)) {
      tx.insert(t.referenceNotes).values(chunk).run();
    }
    if (exercise !== undefined && exercise.from !== exercise.to) {
      tx.update(t.rankingMarks)
        .set({ name: exercise.to })
        .where(
          and(
            eq(t.rankingMarks.kind, "exercise"),
            eq(t.rankingMarks.name, exercise.from),
          ),
        )
        .run();
    }
    also?.(tx);
  });
}

/** The notes of hand edits, every file's or one file's. */
export function loadReferenceNotes(
  db: Db | Tx,
  file?: StoredFile,
): ReferenceNote[] {
  const query = db.select().from(t.referenceNotes);
  return (
    file === undefined
      ? query.all()
      : query.where(inArray(t.referenceNotes.file, [file])).all()
  ).map((n) => ({ ...n }));
}

/**
 * Removes an optional file's data; the thresholds and the anchors go together, and a
 * pending level with them. Returns the number of that level, or undefined.
 */
export function removeReferenceFile(
  db: Db,
  file: RemovableFile,
): number | undefined {
  return db.transaction((tx) => {
    const { exerciseNames, standards, percentileAnchors, ...kept } =
      loadReferenceParts(tx);
    writeParts(
      tx,
      file === FILES.exerciseNames
        ? {
            ...kept,
            ...(standards ? { standards } : {}),
            ...(percentileAnchors ? { percentileAnchors } : {}),
          }
        : { ...kept, ...(exerciseNames ? { exerciseNames } : {}) },
    );
    clearNotes(
      tx,
      file === FILES.exerciseNames
        ? [FILES.exerciseNames]
        : [FILES.standards, FILES.percentileAnchors],
    );
    return dropStalePendingLevel(tx);
  });
}

/** The reference files whose data is saved. */
export function loadedReferenceFiles(db: Db | Tx): ReadonlySet<StoredFile> {
  return new Set(
    db
      .select()
      .from(t.referenceFiles)
      .all()
      .map((r) => r.file),
  );
}

/** Whether every file the ranking needs is loaded. */
export function referenceReady(db: Db): boolean {
  const row = db
    .select({ n: count() })
    .from(t.referenceFiles)
    .where(inArray(t.referenceFiles.file, [...REQUIRED_FILES]))
    .get();
  return row?.n === REQUIRED_FILES.length;
}

const rowid = sql`rowid`;

function loadExercises(db: Db | Tx) {
  return new Map(
    db
      .select()
      .from(t.exercises)
      .orderBy(rowid)
      .all()
      .map((e) => [e.name, e]),
  );
}

function loadExerciseNames(db: Db | Tx) {
  return db.select().from(t.exerciseNames).orderBy(rowid).all();
}

function loadLoadRules(db: Db | Tx): ReferenceData["loadRules"] {
  return db
    .select()
    .from(t.loadRules)
    .orderBy(asc(t.loadRules.id))
    .all()
    .map((r) => ({
      exercise: r.exercise,
      from: r.fromDate,
      until: r.untilDate,
      entry:
        r.kind === "add_empty_weight"
          ? { kind: r.kind, equipment: r.equipment ?? "" }
          : r.kind === "not_comparable"
            ? { kind: r.kind, comment: r.comment }
            : { kind: r.kind },
    }));
}

function loadEmptyWeights(db: Db | Tx) {
  return new Map(
    db
      .select()
      .from(t.emptyWeights)
      .orderBy(rowid)
      .all()
      .map((w) => [w.equipment, w.weightKg]),
  );
}

function loadStandards(db: Db | Tx) {
  const standards = new Map<
    string,
    { bodyweight: number; thresholds: number[] }[]
  >();
  for (const { key } of db.select().from(t.standards).orderBy(rowid).all()) {
    standards.set(key, []);
  }
  const rows = db
    .select()
    .from(t.standardThresholds)
    .orderBy(
      asc(t.standardThresholds.standard),
      asc(t.standardThresholds.bodyweight),
      asc(t.standardThresholds.level),
    )
    .all();
  for (const row of rows) {
    const list = standards.get(row.standard);
    const last = list?.at(-1);
    if (last?.bodyweight === row.bodyweight) {
      last.thresholds.push(row.value);
    } else {
      list?.push({ bodyweight: row.bodyweight, thresholds: [row.value] });
    }
  }
  return standards;
}

function loadPercentileAnchors(db: Db | Tx) {
  return db
    .select()
    .from(t.percentileAnchors)
    .orderBy(asc(t.percentileAnchors.position))
    .all()
    .map((a) => a.percentile);
}

function loadScale(db: Db | Tx): RankScale | undefined {
  const scaleRow = db.select().from(t.rankScale).get();
  if (!scaleRow) return undefined;
  if (scaleRow.basis === "percentile") {
    return {
      basis: "percentile",
      ceiling: scaleRow.ceiling,
      ranks: db
        .select()
        .from(t.scaleRanks)
        .orderBy(asc(t.scaleRanks.position))
        .all()
        .map((r) => ({ name: r.name, share: r.share })),
    };
  }
  const levels: { divisions: string[] }[] = [];
  const divisions = db
    .select()
    .from(t.scaleDivisions)
    .orderBy(asc(t.scaleDivisions.level), asc(t.scaleDivisions.position))
    .all();
  for (const d of divisions) {
    (levels[d.level] ??= { divisions: [] }).divisions.push(d.name);
  }
  return { basis: "level", levels, top: scaleRow.top ?? "" };
}

/** The saved data of each loaded file, in the order the files listed it. */
export function loadReferenceParts(db: Db | Tx): ReferenceParts {
  const loaded = loadedReferenceFiles(db);
  const scale = loaded.has(FILES.scale) ? loadScale(db) : undefined;
  return {
    ...(loaded.has(FILES.exercises) ? { exercises: loadExercises(db) } : {}),
    ...(loaded.has(FILES.exerciseNames)
      ? { exerciseNames: loadExerciseNames(db) }
      : {}),
    ...(loaded.has(FILES.loadRules) ? { loadRules: loadLoadRules(db) } : {}),
    ...(loaded.has(FILES.emptyWeights)
      ? { emptyWeights: loadEmptyWeights(db) }
      : {}),
    ...(loaded.has(FILES.standards) ? { standards: loadStandards(db) } : {}),
    ...(loaded.has(FILES.percentileAnchors)
      ? { percentileAnchors: loadPercentileAnchors(db) }
      : {}),
    ...(scale ? { scale: { scale, emblems: loadRankEmblems(db) } } : {}),
  };
}

/** Rebuilds what the ranking module needs, in the order the files listed it. */
export function loadReferenceData(db: Db): ReferenceData {
  const scale = loadScale(db);
  if (!scale) {
    throw new Error("Reference data is not loaded: no rank scale");
  }
  return {
    exercises: loadExercises(db),
    exerciseNames: loadExerciseNames(db),
    emblems: loadRankEmblems(db),
    loadRules: loadLoadRules(db),
    emptyWeights: loadEmptyWeights(db),
    standards: loadStandards(db),
    percentileAnchors: loadPercentileAnchors(db),
    scale,
    bodyweights: loadBodyweights(db),
  };
}

/** Emblems by rank name; empty when the scale file declared none. */
export function loadRankEmblems(db: Db | Tx): ReadonlyMap<string, RankEmblem> {
  return new Map(
    db
      .select()
      .from(t.rankEmblems)
      .all()
      .map(({ name, color, dots, family }) => [name, { color, dots, family }]),
  );
}
