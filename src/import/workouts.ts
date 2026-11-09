import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { readCsv } from "../csv/read.ts";
import { parseHevyExport } from "../hevy/export.ts";
import { LIFTRANK_REQUIRED, parseLiftrankCsv } from "./liftrank-csv.ts";
import { ImportError, type ImportedSet } from "./types.ts";

/**
 * Reads a workout file in any supported format, told apart by its header: a Hevy export
 * has `exercise_title`, a Liftrank CSV has `date` and `exercise`.
 */
export function parseWorkoutFile(file: string, text: string): ImportedSet[] {
  const problems: string[] = [];
  const header = readCsv(file, text, problems)?.header;
  if (header === undefined) throw new ImportError(problems);
  if (header.includes("exercise_title")) return parseHevyExport(file, text);
  if (LIFTRANK_REQUIRED.every((c) => header.includes(c))) {
    return parseLiftrankCsv(file, text);
  }
  throw new ImportError([
    `${file}: unknown format, expected a Hevy export (column exercise_title) or a Liftrank CSV (columns ${LIFTRANK_REQUIRED.join(", ")})`,
  ]);
}

/** Reads a workout file from disk. */
export function readWorkoutFile(path: string): ImportedSet[] {
  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch {
    throw new ImportError([`${basename(path)}: cannot be read`]);
  }
  return parseWorkoutFile(basename(path), text);
}
