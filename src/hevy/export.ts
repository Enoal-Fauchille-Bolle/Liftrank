import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { z } from "zod";
import { emptyAsNull, nonEmpty, notNegative, num } from "../csv/cells.ts";
import { readCsv, where } from "../csv/read.ts";
import { ImportError, type ImportedSet } from "../import/types.ts";
import { parseHevyDateTime } from "./date.ts";

export const HEVY_SOURCE = "hevy";

// Hevy may add columns to its export, so only the ones read here are required.
const COLUMNS = [
  "start_time",
  "exercise_title",
  "set_index",
  "set_type",
  "weight_kg",
  "reps",
  "duration_seconds",
  "rpe",
] as const;

// `warmup` is the only type that sets are ignored for. The other three come from
// Hevy's API vocabulary: the CSV export is not documented, so any other value is
// reported rather than guessed.
const WARMUP_BY_TYPE = {
  normal: false,
  warmup: true,
  failure: false,
  dropset: false,
} as const;

const wholeNumber = (min: number) =>
  num
    .refine(Number.isInteger, "expected a whole number")
    .refine((n) => n >= min, `must be at least ${String(min)}`);

const startTime = nonEmpty.transform((text, ctx) => {
  try {
    return parseHevyDateTime(text);
  } catch {
    ctx.addIssue({
      code: "custom",
      message: `unrecognized date and time "${text}", expected like "1 nov. 2026, 11:26" or "1 Nov 2026, 11:26"`,
    });
    return z.NEVER;
  }
});

const row = z.object({
  start_time: startTime,
  exercise_title: nonEmpty,
  set_index: wholeNumber(0),
  set_type: z.enum(
    Object.keys(WARMUP_BY_TYPE) as [keyof typeof WARMUP_BY_TYPE],
    "unknown set type",
  ),
  weight_kg: emptyAsNull(notNegative),
  reps: emptyAsNull(wholeNumber(0)),
  duration_seconds: emptyAsNull(notNegative),
  // Hevy records effort as RPE, and the ranking works with repetitions in reserve.
  rpe: emptyAsNull(
    num.refine((n) => n >= 0 && n <= 10, "must be from 0 to 10"),
  ),
});

/**
 * Reads the text of a Hevy CSV export, in French (dates such as `1 nov. 2026, 11:26`)
 * or in English (`1 Nov 2026, 11:26`). `file` only labels the problems.
 */
export function parseHevyExport(file: string, text: string): ImportedSet[] {
  const problems: string[] = [];
  const table = readCsv(file, text, problems);
  if (table) {
    const missing = COLUMNS.filter((c) => !table.header.includes(c));
    const repeated = COLUMNS.filter(
      (c) => table.header.filter((h) => h === c).length > 1,
    );
    if (missing.length > 0) {
      problems.push(`${file}: missing column(s) ${missing.join(", ")}`);
    }
    if (repeated.length > 0) {
      problems.push(`${file}: repeated column(s) ${repeated.join(", ")}`);
    }
    if (missing.length + repeated.length === 0) {
      return readRows(file, table.rows, problems);
    }
  }
  throw new ImportError(problems);
}

function readRows(
  file: string,
  lines: NonNullable<ReturnType<typeof readCsv>>["rows"],
  problems: string[],
) {
  const sets: ImportedSet[] = [];
  const seen = new Map<string, number>();
  for (const { line, cells } of lines) {
    const result = row.safeParse(cells);
    if (!result.success) {
      for (const issue of result.error.issues) {
        problems.push(
          `${file} line ${String(line)}: ${where(issue)}${issue.message}`,
        );
      }
      continue;
    }
    const r = result.data;
    const key = JSON.stringify([r.start_time, r.exercise_title, r.set_index]);
    const first = seen.get(key);
    if (first !== undefined) {
      problems.push(
        `${file} line ${String(line)}: same session, exercise and set number as line ${String(first)}`,
      );
      continue;
    }
    seen.set(key, line);
    sets.push({
      source: HEVY_SOURCE,
      startedAt: r.start_time,
      exercise: r.exercise_title,
      setNumber: r.set_index,
      position: sets.length,
      warmup: WARMUP_BY_TYPE[r.set_type],
      load: r.weight_kg,
      reps: r.reps,
      rir: r.rpe === null ? null : 10 - r.rpe,
      duration: r.duration_seconds,
    });
  }
  if (problems.length > 0) throw new ImportError(problems);
  return sets;
}

/** Reads a Hevy CSV export from disk. */
export function readHevyExportFile(path: string): ImportedSet[] {
  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch {
    throw new ImportError([`${basename(path)}: cannot be read`]);
  }
  return parseHevyExport(basename(path), text);
}
