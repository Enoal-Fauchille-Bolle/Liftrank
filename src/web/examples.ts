import { fileURLToPath } from "node:url";
import type { Db } from "../db/client.ts";
import { loadedReferenceFiles, saveReferenceData } from "../db/reference.ts";
import { sets } from "../db/schema.ts";
import { importSets } from "../db/sets.ts";
import { readWorkoutFile } from "../import/workouts.ts";
import { readReferenceFiles } from "../reference/files.ts";

/** The invented files shipped with the app, `examples/` beside `src/` or `dist/`. */
export const BUNDLED_EXAMPLES = fileURLToPath(
  new URL("../../examples", import.meta.url),
);

const WORKOUT_FILES = ["hevy-workouts.csv", "liftrank-workouts.csv"];

/** What `loadExamples` did: nothing when the database already held data. */
export type ExamplesResult =
  | { readonly loaded: false }
  | {
      readonly loaded: true;
      readonly exercises: number;
      readonly sets: number;
    };

/**
 * Loads the example reference files and workouts into an empty database, so a new
 * instance can be tried at once. A database holding any reference file or set is
 * left as it is, so made-up data never mixes with real data.
 */
export function loadExamples(
  db: Db,
  dir: string = BUNDLED_EXAMPLES,
): ExamplesResult {
  const empty =
    loadedReferenceFiles(db).size === 0 &&
    db.select({ id: sets.id }).from(sets).limit(1).get() === undefined;
  if (!empty) return { loaded: false };

  const reference = readReferenceFiles(dir);
  const workouts = WORKOUT_FILES.map((file) =>
    readWorkoutFile(`${dir}/${file}`),
  );
  // Every file is read before the first write, so a bad file changes nothing.
  saveReferenceData(db, reference);
  let added = 0;
  for (const workout of workouts) added += importSets(db, workout).added;
  return { loaded: true, exercises: reference.exercises.size, sets: added };
}
