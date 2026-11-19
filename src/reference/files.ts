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
} from "./types.ts";

export const FILES = {
  exercises: "exercises.csv",
  exerciseNames: "exercise-names.csv",
  loadRules: "load-rules.csv",
  emptyWeights: "empty-weights.csv",
  standards: "thresholds.csv",
  percentileAnchors: "percentile-anchors.json",
  scale: "scale.json",
  profile: "profile.json",
} as const;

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
  // A chart labels each family once, under one run of ranks.
  const seen = new Set<string>();
  let previous: string | null = null;
  for (const name of ladder) {
    const family = emblems.get(name)?.family ?? null;
    if (family !== null && family !== previous && seen.has(family)) {
      problems.push(
        `${FILES.scale}: families: the ranks of "${family}" are not next to each other`,
      );
    }
    if (family !== null) seen.add(family);
    previous = family;
  }
  return { scale, emblems };
}

function fileExists(source: ReferenceSource, file: string) {
  try {
    return source.read(file) !== null;
  } catch {
    // Reported by the read that follows.
    return true;
  }
}
