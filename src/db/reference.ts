import { asc, count, inArray, sql } from "drizzle-orm";
import type { RankScale } from "../ranking/index.ts";
import { FILES, REQUIRED_FILES, type StoredFile } from "../reference/enums.ts";
import type { RankEmblem, ReferenceData } from "../reference/types.ts";
import { loadBodyweights, mergeBodyweights } from "./bodyweights.ts";
import type { Db } from "./client.ts";
import * as t from "./schema.ts";

// Keeps a single INSERT well under SQLite's limit on bound variables.
const CHUNK = 500;

function chunks<T>(items: readonly T[]) {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += CHUNK) {
    out.push(items.slice(i, i + CHUNK));
  }
  return out;
}

/**
 * Replaces every reference table with `data`, all or nothing. The files are the
 * source of truth, so a reload never merges with what was stored before, except for
 * body weights: the site records them too, so the file's weights are merged by date.
 */
export function saveReferenceData(db: Db, data: ReferenceData): void {
  db.transaction((tx) => {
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

    for (const rows of chunks([...data.exercises.values()])) {
      tx.insert(t.exercises).values(rows).run();
    }
    for (const rows of chunks([...data.exerciseNames])) {
      tx.insert(t.exerciseNames).values(rows).run();
    }
    for (const rows of chunks(
      data.loadRules.map((r) => ({
        exercise: r.exercise,
        fromDate: r.from,
        untilDate: r.until,
        kind: r.entry.kind,
        equipment:
          r.entry.kind === "add_empty_weight" ? r.entry.equipment : null,
        comment: r.entry.kind === "not_comparable" ? r.entry.comment : null,
      })),
    )) {
      tx.insert(t.loadRules).values(rows).run();
    }
    for (const rows of chunks(
      [...data.emptyWeights].map(([equipment, weightKg]) => ({
        equipment,
        weightKg,
      })),
    )) {
      tx.insert(t.emptyWeights).values(rows).run();
    }

    for (const rows of chunks(
      [...data.standards.keys()].map((key) => ({ key })),
    )) {
      tx.insert(t.standards).values(rows).run();
    }
    const thresholds = [...data.standards].flatMap(([standard, rows]) =>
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
      data.percentileAnchors.map((percentile, position) => ({
        position,
        percentile,
      })),
    )) {
      tx.insert(t.percentileAnchors).values(rows).run();
    }

    const { scale } = data;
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

    const emblems = [...data.emblems].map(([name, e]) => ({ name, ...e }));
    if (emblems.length > 0) tx.insert(t.rankEmblems).values(emblems).run();

    // A folder holds every file: an optional one without rows was absent or empty.
    const loaded: StoredFile[] = [...REQUIRED_FILES];
    if (data.exerciseNames.length > 0) loaded.push(FILES.exerciseNames);
    if (data.percentileAnchors.length > 0) {
      loaded.push(FILES.standards, FILES.percentileAnchors);
    }
    tx.insert(t.referenceFiles)
      .values(loaded.map((file) => ({ file })))
      .run();

    mergeBodyweights(tx, data.bodyweights);
  });
}

/** The reference files whose data is saved. */
export function loadedReferenceFiles(db: Db): ReadonlySet<StoredFile> {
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

/** Rebuilds what the ranking module needs, in the order the files listed it. */
export function loadReferenceData(db: Db): ReferenceData {
  const rowid = sql`rowid`;

  const exercises = new Map(
    db
      .select()
      .from(t.exercises)
      .orderBy(rowid)
      .all()
      .map((e) => [e.name, e]),
  );

  const exerciseNames = db.select().from(t.exerciseNames).orderBy(rowid).all();

  const loadRules = db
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

  const emptyWeights = new Map(
    db
      .select()
      .from(t.emptyWeights)
      .orderBy(rowid)
      .all()
      .map((w) => [w.equipment, w.weightKg]),
  );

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

  const percentileAnchors = db
    .select()
    .from(t.percentileAnchors)
    .orderBy(asc(t.percentileAnchors.position))
    .all()
    .map((a) => a.percentile);

  const scaleRow = db.select().from(t.rankScale).get();
  if (!scaleRow) {
    throw new Error("Reference data is not loaded: no rank scale");
  }
  let scale: RankScale;
  if (scaleRow.basis === "percentile") {
    scale = {
      basis: "percentile",
      ceiling: scaleRow.ceiling,
      ranks: db
        .select()
        .from(t.scaleRanks)
        .orderBy(asc(t.scaleRanks.position))
        .all()
        .map((r) => ({ name: r.name, share: r.share })),
    };
  } else {
    const levels: { divisions: string[] }[] = [];
    const divisions = db
      .select()
      .from(t.scaleDivisions)
      .orderBy(asc(t.scaleDivisions.level), asc(t.scaleDivisions.position))
      .all();
    for (const d of divisions) {
      (levels[d.level] ??= { divisions: [] }).divisions.push(d.name);
    }
    scale = { basis: "level", levels, top: scaleRow.top ?? "" };
  }

  return {
    exercises,
    exerciseNames,
    emblems: loadRankEmblems(db),
    loadRules,
    emptyWeights,
    standards,
    percentileAnchors,
    scale,
    bodyweights: loadBodyweights(db),
  };
}

/** Emblems by rank name; empty when the scale file declared none. */
export function loadRankEmblems(db: Db): ReadonlyMap<string, RankEmblem> {
  return new Map(
    db
      .select()
      .from(t.rankEmblems)
      .all()
      .map(({ name, color, dots, family }) => [name, { color, dots, family }]),
  );
}
