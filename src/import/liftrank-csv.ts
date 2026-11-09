import { z } from "zod";
import { emptyAsNull, nonEmpty, notNegative, num } from "../csv/cells.ts";
import { readCsv, where, type CsvTable } from "../csv/read.ts";
import { parseIsoDate } from "../ranking/index.ts";
import { ImportError, type ImportedSet } from "./types.ts";

export const LIFTRANK_SOURCE = "liftrank";

/** Required columns; the others may be left out, and unknown ones are ignored. */
export const LIFTRANK_REQUIRED = ["date", "exercise"] as const;
const OPTIONAL = [
  "set",
  "load_kg",
  "reps",
  "rir",
  "duration_s",
  "warmup",
] as const;

const wholeNumber = (min: number) =>
  num
    .refine(Number.isInteger, "expected a whole number")
    .refine((n) => n >= min, `must be at least ${String(min)}`);

// `2026-10-11`, `2026-10-11 18:30` or `2026-10-11T18:30`, stored `YYYY-MM-DDTHH:MM`.
const DATE = /^(\d{4}-\d{2}-\d{2})(?:[T ](([01]\d|2[0-3]):[0-5]\d))?$/;
const date = nonEmpty.transform((text, ctx) => {
  const match = DATE.exec(text);
  const day = match?.[1];
  let valid = false;
  try {
    valid = day !== undefined && parseIsoDate(day) === day;
  } catch {
    // Reported below.
  }
  if (match === null || day === undefined || !valid) {
    ctx.addIssue({
      code: "custom",
      message: `unrecognized date "${text}", expected like "2026-10-11" or "2026-10-11 18:30"`,
    });
    return z.NEVER;
  }
  return `${day}T${match[2] ?? "00:00"}`;
});

const warmup = z.enum(["", "true", "false"], "expected true, false or empty");

const row = z.object({
  date,
  exercise: nonEmpty,
  set: emptyAsNull(wholeNumber(0)),
  load_kg: emptyAsNull(num),
  reps: emptyAsNull(wholeNumber(0)),
  // Negative when a set stopped short of the target.
  rir: emptyAsNull(num),
  duration_s: emptyAsNull(notNegative),
  warmup,
});

/**
 * Reads a Liftrank workout CSV: one row per set, for notes kept by hand or in a
 * spreadsheet. `file` only labels the problems.
 */
export function parseLiftrankCsv(file: string, text: string): ImportedSet[] {
  const problems: string[] = [];
  const table = readCsv(file, text, problems);
  if (table) {
    const columns = [...LIFTRANK_REQUIRED, ...OPTIONAL];
    const missing = LIFTRANK_REQUIRED.filter((c) => !table.header.includes(c));
    const repeated = columns.filter(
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
  lines: CsvTable["rows"],
  problems: string[],
): ImportedSet[] {
  const sets: ImportedSet[] = [];
  const seen = new Map<string, number>();
  // Highest set number so far for each session and exercise.
  const last = new Map<string, number>();
  for (const { line, cells } of lines) {
    const filled = Object.fromEntries(
      [...LIFTRANK_REQUIRED, ...OPTIONAL].map((c) => [c, cells[c] ?? ""]),
    );
    const result = row.safeParse(filled);
    if (!result.success) {
      for (const issue of result.error.issues) {
        problems.push(
          `${file} line ${String(line)}: ${where(issue)}${issue.message}`,
        );
      }
      continue;
    }
    const r = result.data;
    const exerciseKey = JSON.stringify([r.date, r.exercise]);
    // An empty set number follows the previous set of the same exercise.
    const setNumber = r.set ?? (last.get(exerciseKey) ?? 0) + 1;
    last.set(exerciseKey, Math.max(last.get(exerciseKey) ?? 0, setNumber));
    const key = JSON.stringify([r.date, r.exercise, setNumber]);
    const first = seen.get(key);
    if (first !== undefined) {
      problems.push(
        `${file} line ${String(line)}: same session, exercise and set number as line ${String(first)}`,
      );
      continue;
    }
    seen.set(key, line);
    sets.push({
      source: LIFTRANK_SOURCE,
      startedAt: r.date,
      exercise: r.exercise,
      setNumber,
      position: sets.length,
      warmup: r.warmup === "true",
      load: r.load_kg,
      reps: r.reps,
      rir: r.rir,
      duration: r.duration_s,
    });
  }
  if (problems.length > 0) throw new ImportError(problems);
  return sets;
}
