import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "csv-parse/sync";
import { z } from "zod";
import type { Exercise, StandardRow } from "../ranking/index.ts";
import {
  emptyWeightColumns,
  emptyWeightRow,
  exerciseColumns,
  exerciseRow,
  loadRuleColumns,
  loadRuleRow,
  nonEmpty,
  notNegative,
  percentileAnchorsFile,
  positive,
  profileFile,
  rankScaleFile,
} from "./schemas.ts";
import { ReferenceDataError, type ReferenceData } from "./types.ts";

export const FILES = {
  exercises: "exercises.csv",
  loadRules: "load-rules.csv",
  emptyWeights: "empty-weights.csv",
  standards: "thresholds.csv",
  percentileAnchors: "percentile-anchors.json",
  scale: "scale.json",
  profile: "profile.json",
} as const;

const LEVEL_COLUMN = /^level_(\d+)$/;

interface CsvTable {
  readonly header: readonly string[];
  readonly rows: readonly {
    readonly line: number;
    readonly cells: Record<string, string>;
  }[];
}

const where = (issue: z.core.$ZodIssue) =>
  issue.path.length > 0 ? `${issue.path.map(String).join(".")}: ` : "";

function readText(dir: string, file: string, problems: string[]) {
  try {
    return readFileSync(join(dir, file), "utf8");
  } catch (error) {
    const missing =
      error instanceof Error && "code" in error && error.code === "ENOENT";
    problems.push(`${file}: ${missing ? "file not found" : "cannot be read"}`);
    return undefined;
  }
}

function readCsv(file: string, text: string, problems: string[]) {
  let header: string[] = [];
  try {
    const parsed = parse<Record<string, string>>(text, {
      columns: (first: string[]) => {
        header = first;
        return first;
      },
      bom: true,
      trim: true,
      skip_empty_lines: true,
      info: true,
    }) as unknown as {
      info: { lines: number };
      record: Record<string, string>;
    }[];
    return {
      header,
      rows: parsed.map(({ info, record }) => ({
        line: info.lines,
        cells: record,
      })),
    } satisfies CsvTable;
  } catch (error) {
    problems.push(
      `${file}: ${error instanceof Error ? error.message : "cannot be parsed"}`,
    );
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
  dir: string,
  file: string,
  columns: readonly string[],
  schema: S,
  problems: string[],
): z.output<S>[] {
  const text = readText(dir, file, problems);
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
  dir: string,
  file: string,
  schema: S,
  problems: string[],
): z.output<S> | undefined {
  const text = readText(dir, file, problems);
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
function readStandards(dir: string, problems: string[]) {
  const file = FILES.standards;
  const text = readText(dir, file, problems);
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
    const rows = standards.get(key) ?? [];
    if (rows.some((r) => r.bodyweight === bodyweight)) {
      problems.push(
        `${file} line ${String(line)}: standard "${key}" already has body weight ${String(bodyweight)}`,
      );
      continue;
    }
    rows.push({
      bodyweight,
      thresholds: levelColumns.map((_, i) =>
        Number(row[`level_${String(i + 1)}`]),
      ),
    });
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

/**
 * Reads the reference files of a directory and checks them against each other.
 * Standards and percentile anchors are optional but come together: an instance
 * without them ranks nothing, and says why for each exercise.
 */
export function readReferenceFiles(dir: string): ReferenceData {
  const problems: string[] = [];

  const exercises: Exercise[] = readRows(
    dir,
    FILES.exercises,
    exerciseColumns,
    exerciseRow,
    problems,
  );
  // An unreadable exercise list would make every load rule look unknown.
  const exercisesRead = problems.length === 0;
  const loadRules = readRows(
    dir,
    FILES.loadRules,
    loadRuleColumns,
    loadRuleRow,
    problems,
  );
  const weights = readRows(
    dir,
    FILES.emptyWeights,
    emptyWeightColumns,
    emptyWeightRow,
    problems,
  );
  const scale = readJson(dir, FILES.scale, rankScaleFile, problems);
  const profile = readJson(dir, FILES.profile, profileFile, problems);

  const hasStandards = fileExists(dir, FILES.standards);
  const hasAnchors = fileExists(dir, FILES.percentileAnchors);
  if (hasStandards !== hasAnchors) {
    problems.push(
      `${hasStandards ? FILES.percentileAnchors : FILES.standards}: required together with ${hasStandards ? FILES.standards : FILES.percentileAnchors}`,
    );
  }
  const standardsFile = hasStandards ? readStandards(dir, problems) : undefined;
  const anchors = hasAnchors
    ? readJson(dir, FILES.percentileAnchors, percentileAnchorsFile, problems)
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

  if (problems.length > 0 || !scale || !profile) {
    throw new ReferenceDataError(problems);
  }
  return {
    exercises: new Map(exercises.map((e) => [e.name, e])),
    loadRules,
    emptyWeights: new Map(weights.map((w) => [w.equipment, w.weight_kg])),
    standards: standardsFile?.standards ?? new Map(),
    percentileAnchors: anchors ?? [],
    scale,
    bodyweight: profile.bodyweight,
  };
}

function fileExists(dir: string, file: string) {
  return existsSync(join(dir, file));
}
