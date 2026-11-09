import { parseArgs } from "node:util";
import { openDatabase } from "../db/client.ts";
import { loadRankingData } from "../db/ranking-data.ts";
import { saveReferenceData } from "../db/reference.ts";
import { importSets } from "../db/sets.ts";
import { readWorkoutFile } from "../import/workouts.ts";
import { latestSetDate, rankAt } from "../ranking/index.ts";
import { readReferenceFiles } from "../reference/files.ts";
import { formatImport, formatSnapshot } from "./format.ts";

export const DEFAULT_DB = "liftrank.db";

export const USAGE = `Usage: pnpm rank <command> [--db <file>]

Commands:
  reference <dir>   Load the reference files of a directory (replaces what is stored)
  import <file>     Import a workout CSV: a Hevy export or a Liftrank CSV
  show              Print the current ranking

Options:
  --db <file>       SQLite file to use (default: ${DEFAULT_DB})`;

/** Raised for a command line that cannot be understood. */
export class UsageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UsageError";
  }
}

function parse(args: readonly string[]) {
  try {
    return parseArgs({
      args: [...args],
      options: { db: { type: "string" } },
      allowPositionals: true,
    });
  } catch (error) {
    throw new UsageError(
      error instanceof Error ? error.message : String(error),
    );
  }
}

/** Runs one command and sends what it prints to `print`, line by line. */
export function runCli(
  args: readonly string[],
  print: (line: string) => void,
): void {
  const { values, positionals } = parse(args);
  const [command, target, ...extra] = positionals;
  const needsTarget = command === "reference" || command === "import";

  if (
    command === undefined ||
    !["reference", "import", "show"].includes(command)
  ) {
    throw new UsageError(
      command === undefined
        ? "No command given"
        : `Unknown command "${command}"`,
    );
  }
  if (needsTarget && target === undefined) {
    throw new UsageError(
      `"${command}" needs ${command === "reference" ? "a directory" : "a file"}`,
    );
  }
  if (extra.length > 0 || (!needsTarget && target !== undefined)) {
    throw new UsageError("Too many arguments");
  }

  const database = openDatabase(values.db ?? DEFAULT_DB);
  try {
    const { db } = database;
    if (command === "reference" && target !== undefined) {
      const data = readReferenceFiles(target);
      saveReferenceData(db, data);
      print(
        `Loaded ${String(data.exercises.size)} exercises and ${String(data.exerciseNames.length)} source names from ${target}`,
      );
    } else if (command === "import" && target !== undefined) {
      for (const line of formatImport(
        importSets(db, readWorkoutFile(target)),
      )) {
        print(line);
      }
    } else {
      const data = loadRankingData(db);
      if (data.sets.length === 0) {
        print("No set stored yet: import an export first.");
        return;
      }
      for (const line of formatSnapshot(rankAt(data, latestSetDate(data)))) {
        print(line);
      }
    }
  } finally {
    database.close();
  }
}
