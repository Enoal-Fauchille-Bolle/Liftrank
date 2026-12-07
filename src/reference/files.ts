import { readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { nonEmpty, notNegative, positive } from "../csv/cells.ts";
import { readCsv, where } from "../csv/read.ts";
import {
  compareCodePoints,
  type Exercise,
  type RankScale,
  type StandardRow,
} from "../ranking/index.ts";
import { FILES } from "./enums.ts";
import {
  emptyWeightColumns,
  emptyWeightRow,
  exerciseColumns,
  exerciseNameColumns,
  exerciseNameRow,
  exerciseRow,
  loadRuleColumns,
  loadRuleRow,
  percentileAnchorsFile,
  profileFile,
  rankScaleFile,
} from "./schemas.ts";
import {
  ReferenceDataError,
  type RankEmblem,
  type ReferenceData,
  type ReferenceParts,
  type ReferenceUpdate,
} from "./types.ts";

export { FILES };

const LEVEL_COLUMN = /^level_(\d+)$/;

/** Where the reference files come from: a folder on disk, or files sent to the site. */
export interface ReferenceSource {
  /** The text of a file, `null` when it is missing. Throws when it cannot be read. */
  read(file: string): string | null;
}

/** The files of a folder on disk. */
export function folderSource(dir: string): ReferenceSource {
  return {
    read: (file) => {
      try {
        return readFileSync(join(dir, file), "utf8");
      } catch (error) {
        if (
          error instanceof Error &&
          "code" in error &&
          error.code === "ENOENT"
        )
          return null;
        throw error;
      }
    },
  };
}

/** Files already in memory, by name. */
export function memorySource(
  files: ReadonlyMap<string, string>,
): ReferenceSource {
  return { read: (file) => files.get(file) ?? null };
}

function readText(source: ReferenceSource, file: string, problems: string[]) {
  try {
    const text = source.read(file);
    if (text === null) problems.push(`${file}: file not found`);
    return text ?? undefined;
  } catch {
    problems.push(`${file}: cannot be read`);
    return undefined;
  }
}

function checkHeader(
  file: string,
  header: readonly string[],
  expected: readonly string[],
  problems: string[],
) {
  const missing = expected.filter((c) => !header.includes(c));
  const unknown = header.filter((c) => !expected.includes(c));
  const repeated = header.filter((c, i) => header.indexOf(c) !== i);
  if (missing.length > 0) {
    problems.push(`${file}: missing column(s) ${missing.join(", ")}`);
  }
  if (unknown.length > 0) {
    problems.push(`${file}: unknown column(s) ${unknown.join(", ")}`);
  }
  if (repeated.length > 0) {
    problems.push(`${file}: repeated column(s) ${repeated.join(", ")}`);
  }
  return missing.length + unknown.length + repeated.length === 0;
}

/** Reads a CSV file whose columns are fixed and parses each row with `schema`. */
function readRows<S extends z.ZodType>(
  source: ReferenceSource,
  file: string,
  columns: readonly string[],
  schema: S,
  problems: string[],
): z.output<S>[] {
  const text = readText(source, file, problems);
  const table = text === undefined ? undefined : readCsv(file, text, problems);
  if (!table || !checkHeader(file, table.header, columns, problems)) return [];

  const rows: z.output<S>[] = [];
  for (const { line, cells } of table.rows) {
    const result = schema.safeParse(cells);
    if (result.success) {
      rows.push(result.data);
    } else {
      for (const issue of result.error.issues) {
        problems.push(
          `${file} line ${String(line)}: ${where(issue)}${issue.message}`,
        );
      }
    }
  }
  return rows;
}

function readJson<S extends z.ZodType>(
  source: ReferenceSource,
  file: string,
  schema: S,
  problems: string[],
): z.output<S> | undefined {
  const text = readText(source, file, problems);
  if (text === undefined) return undefined;
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    problems.push(`${file}: not valid JSON`);
    return undefined;
  }
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  for (const issue of result.error.issues) {
    problems.push(`${file}: ${where(issue)}${issue.message}`);
  }
  return undefined;
}

/**
 * Standards are written wide: `standard`, `bodyweight`, then `level_1` to `level_n`,
 * lowest level first. The header fixes `n`, which must be the same for the whole file
 * because the percentile anchors are shared.
 */
function readStandards(source: ReferenceSource, problems: string[]) {
  const file = FILES.standards;
  const text = readText(source, file, problems);
  const table = text === undefined ? undefined : readCsv(file, text, problems);
  if (!table) return undefined;

  const levelColumns = table.header.filter((c) => LEVEL_COLUMN.test(c));
  const expected = [
    "standard",
    "bodyweight",
    ...levelColumns.map((_, i) => `level_${String(i + 1)}`),
  ];
  const valid = checkHeader(file, table.header, expected, problems);
  if (levelColumns.length < 2) {
    problems.push(`${file}: needs at least level_1 and level_2`);
  }
  if (!valid || levelColumns.length < 2) return undefined;

  const rowSchema = z.strictObject({
    standard: nonEmpty,
    bodyweight: positive,
    ...Object.fromEntries(
      levelColumns.map((_, i) => [`level_${String(i + 1)}`, notNegative]),
    ),
  });

  const standards = new Map<string, StandardRow[]>();
  for (const { line, cells } of table.rows) {
    const result = rowSchema.safeParse(cells);
    if (!result.success) {
      for (const issue of result.error.issues) {
        problems.push(
          `${file} line ${String(line)}: ${where(issue)}${issue.message}`,
        );
      }
      continue;
    }
    const row = result.data as Record<string, string | number>;
    const key = String(row["standard"]);
    const bodyweight = Number(row["bodyweight"]);
    const thresholds = levelColumns.map((_, i) =>
      Number(row[`level_${String(i + 1)}`]),
    );
    const notRising = thresholds.flatMap((value, i) =>
      i > 0 && value <= (thresholds[i - 1] ?? 0)
        ? [
            `${file} line ${String(line)}: level_${String(i + 1)} (${String(value)}) must be greater than level_${String(i)} (${String(thresholds[i - 1])})`,
          ]
        : [],
    );
    if (notRising.length > 0) {
      problems.push(...notRising);
      continue;
    }
    const rows = standards.get(key) ?? [];
    if (rows.some((r) => r.bodyweight === bodyweight)) {
      problems.push(
        `${file} line ${String(line)}: standard "${key}" already has body weight ${String(bodyweight)}`,
      );
      continue;
    }
    rows.push({ bodyweight, thresholds });
    standards.set(key, rows);
  }
  for (const [key, rows] of standards) {
    if (rows.length < 2) {
      problems.push(
        `${file}: standard "${key}" needs at least two body weights`,
      );
    }
  }
  return { standards, levels: levelColumns.length };
}

function findDuplicates(values: readonly string[]) {
  return values.filter((v, i) => values.indexOf(v) !== i);
}

/** Reads the reference files of a directory: see `parseReferenceFiles`. */
export function readReferenceFiles(dir: string): ReferenceData {
  return parseReferenceFiles(folderSource(dir));
}

/**
 * Reads the reference files of a source and checks them against each other.
 * Standards and percentile anchors are optional but come together: an instance
 * without them ranks nothing, and says why for each exercise.
 */
export function parseReferenceFiles(source: ReferenceSource): ReferenceData {
  const problems: string[] = [];

  const exercises: Exercise[] = readRows(
    source,
    FILES.exercises,
    exerciseColumns,
    exerciseRow,
    problems,
  );
  // An unreadable exercise list would make every load rule look unknown.
  const exercisesRead = problems.length === 0;
  const loadRules = readRows(
    source,
    FILES.loadRules,
    loadRuleColumns,
    loadRuleRow,
    problems,
  );
  const weights = readRows(
    source,
    FILES.emptyWeights,
    emptyWeightColumns,
    emptyWeightRow,
    problems,
  );
  // Optional: without it every name a source uses is reported as unmapped.
  const exerciseNames = fileExists(source, FILES.exerciseNames)
    ? readRows(
        source,
        FILES.exerciseNames,
        exerciseNameColumns,
        exerciseNameRow,
        problems,
      )
    : [];
  const scaleFile = readJson(source, FILES.scale, rankScaleFile, problems);
  const { scale, emblems } = scaleFile
    ? splitScaleFile(scaleFile, problems)
    : { scale: undefined, emblems: new Map<string, RankEmblem>() };
  // Optional: weights can also be entered on the site.
  const profile = fileExists(source, FILES.profile)
    ? readJson(source, FILES.profile, profileFile, problems)
    : { bodyweights: [] };

  const hasStandards = fileExists(source, FILES.standards);
  const hasAnchors = fileExists(source, FILES.percentileAnchors);
  if (hasStandards !== hasAnchors) {
    problems.push(
      `${hasStandards ? FILES.percentileAnchors : FILES.standards}: required together with ${hasStandards ? FILES.standards : FILES.percentileAnchors}`,
    );
  }
  const standardsFile = hasStandards
    ? readStandards(source, problems)
    : undefined;
  const anchors = hasAnchors
    ? readJson(source, FILES.percentileAnchors, percentileAnchorsFile, problems)
    : undefined;
  if (standardsFile && anchors && anchors.length !== standardsFile.levels + 1) {
    problems.push(
      `${FILES.percentileAnchors}: has ${String(anchors.length)} values, expected ${String(standardsFile.levels + 1)} (one more than the ${String(standardsFile.levels)} levels of ${FILES.standards})`,
    );
  }

  for (const name of findDuplicates(exercises.map((e) => e.name))) {
    problems.push(`${FILES.exercises}: exercise "${name}" appears twice`);
  }
  for (const equipment of findDuplicates(weights.map((w) => w.equipment))) {
    problems.push(
      `${FILES.emptyWeights}: equipment "${equipment}" appears twice`,
    );
  }
  const known = new Set(exercises.map((e) => e.name));
  for (const rule of loadRules) {
    if (exercisesRead && !known.has(rule.exercise)) {
      problems.push(
        `${FILES.loadRules}: exercise "${rule.exercise}" is not in ${FILES.exercises}`,
      );
    }
  }

  const sourceNames = exerciseNames.map((n) => `${n.source}\u0000${n.name}`);
  for (const key of findDuplicates(sourceNames)) {
    const [source, name] = key.split("\u0000");
    problems.push(
      `${FILES.exerciseNames}: name "${name ?? ""}" of source "${source ?? ""}" appears twice`,
    );
  }
  for (const { exercise } of exerciseNames) {
    if (exercisesRead && !known.has(exercise)) {
      problems.push(
        `${FILES.exerciseNames}: exercise "${exercise}" is not in ${FILES.exercises}`,
      );
    }
  }

  if (problems.length > 0 || !scale || !profile) {
    throw new ReferenceDataError(problems);
  }
  return {
    exercises: new Map(exercises.map((e) => [e.name, e])),
    exerciseNames,
    emblems,
    loadRules,
    emptyWeights: new Map(weights.map((w) => [w.equipment, w.weight_kg])),
    standards: standardsFile?.standards ?? new Map(),
    percentileAnchors: anchors ?? [],
    scale,
    bodyweights: [...profile.bodyweights].sort((a, b) =>
      compareCodePoints(a.date, b.date),
    ),
  };
}

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

/** The number of levels of saved standards, or undefined when none has a row. */
function savedLevels(standards: ReferenceParts["standards"]) {
  for (const rows of standards?.values() ?? []) {
    const first = rows[0];
    if (first) return first.thresholds.length;
  }
  return undefined;
}

/**
 * Reads the files a source holds, each one alone, and checks them against each other
 * and against `saved`, the data already stored: see `checkReferenceParts`. Files the
 * source lacks stay as saved.
 */
export function checkReferenceUpdate(
  source: ReferenceSource,
  saved: ReferenceParts,
): ReferenceUpdate {
  const read = readReferenceUpdate(source);
  const checked = checkReferenceParts(read.accepted, saved, read.levels);
  return {
    accepted: checked.accepted,
    ...(read.bodyweights === undefined
      ? {}
      : { bodyweights: read.bodyweights }),
    // A file refused when read is never checked, so no file is in both.
    refused: new Map([...read.refused, ...checked.refused]),
  };
}

/** Reads each file of a source alone: its format, and the rules within the file. */
function readReferenceUpdate(source: ReferenceSource) {
  const accepted: Mutable<ReferenceParts> = {};
  const refused = new Map<string, string[]>();
  let bodyweights: ReferenceUpdate["bodyweights"];
  let sentLevels: number | undefined;

  /** Reads one file into its own list of problems; true when it has none. */
  const read = <T>(file: string, run: (problems: string[]) => T) => {
    const problems: string[] = [];
    const value = run(problems);
    if (problems.length > 0) refused.set(file, problems);
    return problems.length === 0 ? value : undefined;
  };

  if (fileExists(source, FILES.exercises)) {
    const rows = read(FILES.exercises, (problems) => {
      const exercises: Exercise[] = readRows(
        source,
        FILES.exercises,
        exerciseColumns,
        exerciseRow,
        problems,
      );
      for (const name of findDuplicates(exercises.map((e) => e.name))) {
        problems.push(`${FILES.exercises}: exercise "${name}" appears twice`);
      }
      return exercises;
    });
    if (rows) accepted.exercises = new Map(rows.map((e) => [e.name, e]));
  }
  if (fileExists(source, FILES.exerciseNames)) {
    const names = read(FILES.exerciseNames, (problems) => {
      const rows = readRows(
        source,
        FILES.exerciseNames,
        exerciseNameColumns,
        exerciseNameRow,
        problems,
      );
      const keys = rows.map((n) => `${n.source}\u0000${n.name}`);
      for (const key of findDuplicates(keys)) {
        const [from, name] = key.split("\u0000");
        problems.push(
          `${FILES.exerciseNames}: name "${name ?? ""}" of source "${from ?? ""}" appears twice`,
        );
      }
      return rows;
    });
    if (names) accepted.exerciseNames = names;
  }
  if (fileExists(source, FILES.loadRules)) {
    const rules = read(FILES.loadRules, (problems) =>
      readRows(source, FILES.loadRules, loadRuleColumns, loadRuleRow, problems),
    );
    if (rules) accepted.loadRules = rules;
  }
  if (fileExists(source, FILES.emptyWeights)) {
    const weights = read(FILES.emptyWeights, (problems) => {
      const rows = readRows(
        source,
        FILES.emptyWeights,
        emptyWeightColumns,
        emptyWeightRow,
        problems,
      );
      for (const equipment of findDuplicates(rows.map((w) => w.equipment))) {
        problems.push(
          `${FILES.emptyWeights}: equipment "${equipment}" appears twice`,
        );
      }
      return rows;
    });
    if (weights) {
      accepted.emptyWeights = new Map(
        weights.map((w) => [w.equipment, w.weight_kg]),
      );
    }
  }
  if (fileExists(source, FILES.standards)) {
    const file = read(FILES.standards, (problems) =>
      readStandards(source, problems),
    );
    if (file) {
      accepted.standards = file.standards;
      sentLevels = file.levels;
    }
  }
  if (fileExists(source, FILES.percentileAnchors)) {
    const anchors = read(FILES.percentileAnchors, (problems) =>
      readJson(
        source,
        FILES.percentileAnchors,
        percentileAnchorsFile,
        problems,
      ),
    );
    if (anchors) accepted.percentileAnchors = anchors;
  }
  if (fileExists(source, FILES.scale)) {
    const scale = read(FILES.scale, (problems) => {
      const file = readJson(source, FILES.scale, rankScaleFile, problems);
      return file ? splitScaleFile(file, problems) : undefined;
    });
    if (scale) accepted.scale = scale;
  }
  if (fileExists(source, FILES.profile)) {
    const profile = read(FILES.profile, (problems) =>
      readJson(source, FILES.profile, profileFile, problems),
    );
    if (profile) {
      bodyweights = [...profile.bodyweights].sort((a, b) =>
        compareCodePoints(a.date, b.date),
      );
    }
  }

  return { accepted, refused, levels: sentLevels, bodyweights };
}

/**
 * Checks the data of some files, `sent`, against each other and against `saved`, the
 * data already stored. A file with a problem is refused alone and the other files are
 * checked against the saved version of it, so a file that relies on a refused one can
 * be refused in turn. `levels` is the number of levels of the sent thresholds, needed
 * only when they have no row; otherwise their rows tell it. `byHand` accepts anchors
 * without thresholds, so an instance can start its percentiles from nothing; a file
 * of anchors still needs the thresholds.
 */
export function checkReferenceParts(
  sent: ReferenceParts,
  saved: ReferenceParts,
  levels?: number,
  byHand = false,
): Pick<ReferenceUpdate, "accepted" | "refused"> {
  const accepted: Mutable<ReferenceParts> = { ...sent };
  const refused = new Map<string, string[]>();
  const sentLevels = levels ?? savedLevels(sent.standards);

  // Refusing a file changes what the others are checked against: repeat until stable.
  const refuse = (
    file: string,
    key: keyof ReferenceParts,
    problems: readonly string[],
  ) => {
    // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
    delete accepted[key];
    refused.set(file, [...(refused.get(file) ?? []), ...problems]);
  };
  for (let changed = true; changed;) {
    changed = false;
    const known = accepted.exercises ?? saved.exercises ?? new Map();
    const users = [
      {
        file: FILES.loadRules,
        key: "loadRules",
        sent: accepted.loadRules,
        exercises: (accepted.loadRules ?? saved.loadRules ?? []).map(
          (r) => r.exercise,
        ),
      },
      {
        file: FILES.exerciseNames,
        key: "exerciseNames",
        sent: accepted.exerciseNames,
        exercises: (accepted.exerciseNames ?? saved.exerciseNames ?? []).map(
          (n) => n.exercise,
        ),
      },
    ] as const;
    const dropped: string[] = [];
    for (const { file, key, sent, exercises } of users) {
      const missing = exercises.filter((e) => !known.has(e));
      // Saved files agree with each other, so only a sent file can be at fault.
      if (missing.length === 0 || (!sent && !accepted.exercises)) continue;
      if (sent) {
        refuse(
          file,
          key,
          missing.map(
            (e) => `${file}: exercise "${e}" is not in ${FILES.exercises}`,
          ),
        );
      } else {
        for (const e of new Set(missing)) {
          dropped.push(
            `${FILES.exercises}: exercise "${e}" is missing, but the saved ${file} uses it`,
          );
        }
      }
      changed = true;
    }
    if (dropped.length > 0) refuse(FILES.exercises, "exercises", dropped);
    if (changed) continue;

    const standards = accepted.standards ?? saved.standards;
    const anchors = accepted.percentileAnchors ?? saved.percentileAnchors;
    if (accepted.standards && !anchors) {
      refuse(FILES.standards, "standards", [
        `${FILES.standards}: needs ${FILES.percentileAnchors}, sent with it or already loaded`,
      ]);
      changed = true;
    } else if (accepted.percentileAnchors && !standards && !byHand) {
      refuse(FILES.percentileAnchors, "percentileAnchors", [
        `${FILES.percentileAnchors}: needs ${FILES.standards}, sent with it or already loaded`,
      ]);
      changed = true;
    } else if (anchors && (accepted.standards ?? accepted.percentileAnchors)) {
      const levels = accepted.standards
        ? sentLevels
        : savedLevels(saved.standards);
      if (levels !== undefined && anchors.length !== levels + 1) {
        const problem = `${FILES.percentileAnchors}: has ${String(anchors.length)} values, expected ${String(levels + 1)} (one more than the ${String(levels)} levels of ${FILES.standards})`;
        if (accepted.percentileAnchors) {
          refuse(FILES.percentileAnchors, "percentileAnchors", [problem]);
        }
        if (accepted.standards) refuse(FILES.standards, "standards", [problem]);
        changed = true;
      }
    }
  }

  return { accepted, refused };
}

/** Separates the scale the ranking reads from the emblem fields the site reads. */
function splitScaleFile(
  file: z.output<typeof rankScaleFile>,
  problems: string[],
): { scale: RankScale; emblems: Map<string, RankEmblem> } {
  const scale: RankScale =
    file.basis === "percentile"
      ? { basis: "percentile", ceiling: file.ceiling, ranks: file.ranks }
      : { basis: "level", levels: file.levels, top: file.top };
  // Ladder order, from the lowest rank upwards.
  const ladder =
    scale.basis === "percentile"
      ? scale.ranks.map((r) => r.name)
      : [...scale.levels.flatMap((l) => l.divisions), scale.top];
  const names = new Set(ladder);
  const emblems = new Map<string, RankEmblem>();
  const set = (
    field: "colors" | "dots" | "families",
    name: string,
    change: Partial<RankEmblem>,
  ) => {
    if (!names.has(name)) {
      problems.push(
        `${FILES.scale}: ${field}: "${name}" is not a rank of the scale`,
      );
      return;
    }
    const emblem = emblems.get(name) ?? {
      color: null,
      dots: null,
      family: null,
    };
    emblems.set(name, { ...emblem, ...change });
  };
  for (const [name, color] of Object.entries(file.colors ?? {})) {
    set("colors", name, { color });
  }
  for (const [name, dots] of Object.entries(file.dots ?? {})) {
    set("dots", name, { dots });
  }
  for (const [name, family] of Object.entries(file.families ?? {})) {
    set("families", name, { family });
  }
  for (const family of splitFamilies(ladder, emblems)) {
    problems.push(
      `${FILES.scale}: families: the ranks of "${family}" are not next to each other`,
    );
  }
  return { scale, emblems };
}

/**
 * The families whose ranks do not follow each other on the ladder, which runs from the
 * lowest rank. A chart labels each family once, under one run of ranks.
 */
export function splitFamilies(
  ladder: readonly string[],
  emblems: ReadonlyMap<string, RankEmblem>,
): string[] {
  const split: string[] = [];
  const seen = new Set<string>();
  let previous: string | null = null;
  for (const name of ladder) {
    const family = emblems.get(name)?.family ?? null;
    if (family !== null && family !== previous && seen.has(family)) {
      split.push(family);
    }
    if (family !== null) seen.add(family);
    previous = family;
  }
  return split;
}

function fileExists(source: ReferenceSource, file: string) {
  try {
    return source.read(file) !== null;
  } catch {
    // Reported by the read that follows.
    return true;
  }
}
