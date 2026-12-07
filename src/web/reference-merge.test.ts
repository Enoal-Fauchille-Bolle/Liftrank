import { afterEach, describe, expect, it } from "vitest";
import { openDatabase, type OpenDatabase } from "../db/client.ts";
import {
  loadReferenceNotes,
  loadReferenceParts,
  saveReferenceData,
  saveReferenceParts,
} from "../db/reference.ts";
import { partCells } from "../reference/cells.ts";
import { FILES } from "../reference/enums.ts";
import {
  checkReferenceUpdate,
  memorySource,
  readReferenceFiles,
} from "../reference/files.ts";
import { applyMergeChoices } from "../reference/merge.ts";
import { diffNotes } from "../reference/notes.ts";
import type { Exercise } from "../ranking/index.ts";
import { EXAMPLES_DIR } from "../test-support/paths.ts";
import {
  mergedNotes,
  mergedTexts,
  planReferenceMerge,
} from "./reference-merge.ts";

const open: OpenDatabase[] = [];
afterEach(() => {
  for (const database of open.splice(0)) database.close();
});

function memoryDb() {
  const database = openDatabase(":memory:");
  open.push(database);
  return database.db;
}

const data = readReferenceFiles(EXAMPLES_DIR);

/** The example exercises with some muscles changed. */
function withMuscles(muscles: Record<string, string>) {
  return new Map(
    [...data.exercises].map(([name, e]): [string, Exercise] => [
      name,
      { ...e, muscle: muscles[name] ?? e.muscle },
    ]),
  );
}

describe("planReferenceMerge", () => {
  it("merges nothing for a file loaded for the first time", () => {
    const db = memoryDb();
    saveReferenceParts(db, { exercises: data.exercises });
    expect(
      planReferenceMerge(db, { emptyWeights: data.emptyWeights }),
    ).toBeUndefined();
  });

  it("keeps a hand edit against a new file and notes it again", () => {
    const db = memoryDb();
    saveReferenceData(db, data);
    // By hand: Bench press counted as Pecs.
    const edited = withMuscles({ "Bench press": "Pecs" });
    saveReferenceParts(
      db,
      { exercises: edited },
      [],
      diffNotes(
        FILES.exercises,
        partCells(FILES.exercises, { exercises: data.exercises }),
        partCells(FILES.exercises, { exercises: edited }),
      ),
    );
    // The new file: Push-up counted as Triceps.
    const sent = withMuscles({ "Push-up": "Triceps" });
    const merge = planReferenceMerge(db, { exercises: sent });
    expect(merge?.changes.map((c) => [c.id, c.outcome])).toEqual([
      [`cell:${FILES.exercises}:Bench press\u0000\u0000muscle`, "yours"],
      [`cell:${FILES.exercises}:Push-up\u0000\u0000muscle`, "file"],
    ]);
    if (!merge) return;

    const result = applyMergeChoices(merge);
    if (!result.ok) throw new Error(result.unresolved.join(", "));
    const update = checkReferenceUpdate(
      memorySource(mergedTexts(new Map(), result.files)),
      loadReferenceParts(db),
    );
    expect(update.refused.size).toBe(0);
    saveReferenceParts(
      db,
      update.accepted,
      [],
      mergedNotes(merge, update.accepted),
    );

    expect(loadReferenceParts(db).exercises).toEqual(
      withMuscles({ "Bench press": "Pecs", "Push-up": "Triceps" }),
    );
    expect(loadReferenceNotes(db)).toEqual([
      {
        file: FILES.exercises,
        rowKey: "Bench press",
        rowKey2: "",
        field: "muscle",
        kind: "changed",
        original: "Chest",
      },
    ]);
  });

  it("rebuilds the last file from the notes", () => {
    const db = memoryDb();
    saveReferenceData(db, data);
    const edited = withMuscles({ Plank: "Core" });
    saveReferenceParts(
      db,
      { exercises: edited },
      [],
      diffNotes(
        FILES.exercises,
        partCells(FILES.exercises, { exercises: data.exercises }),
        partCells(FILES.exercises, { exercises: edited }),
      ),
    );
    // The same file sent again: the hand edit stays, nothing else changes.
    const merge = planReferenceMerge(db, { exercises: data.exercises });
    expect(merge?.changes.map((c) => c.outcome)).toEqual(["yours"]);
  });
});
