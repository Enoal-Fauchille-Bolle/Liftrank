import { afterEach, describe, expect, it } from "vitest";
import { openDatabase, type OpenDatabase } from "../db/client.ts";
import { loadRankingViews } from "../db/ranking-data.ts";
import { saveReferenceData } from "../db/reference.ts";
import { importSets } from "../db/sets.ts";
import { readHevyExportFile } from "../hevy/export.ts";
import { readReferenceFiles } from "../reference/files.ts";
import { EXAMPLES_DIR } from "../test-support/paths.ts";
import { cardView } from "./assistant-changes.ts";
import { fr } from "./strings.ts";

const open: OpenDatabase[] = [];
afterEach(() => {
  for (const database of open.splice(0)) database.close();
});

function exampleDb() {
  const database = openDatabase(":memory:");
  open.push(database);
  const { db } = database;
  saveReferenceData(db, readReferenceFiles(EXAMPLES_DIR));
  importSets(db, readHevyExportFile(`${EXAMPLES_DIR}/hevy-workouts.csv`));
  return db;
}

describe("the ranks of a card", () => {
  const { overall } = fr.marks.preview;
  const names = (moves: readonly { readonly name: string }[] = []) =>
    moves.map((m) => m.name);

  it("shows the overall rank, then the two largest moves", () => {
    const view = cardView(exampleDb(), {
      kind: "bodyweight",
      change: { date: "2026-03-31", bodyweight: 71.5 },
    });
    // 4, 35 and 17 points. The barbell curl moves as much as its muscle, which goes first.
    expect(names(view?.moves)).toEqual([overall, "Bench press", "Biceps"]);
    expect(names(view?.more)).toEqual([
      "Abs",
      "Chest",
      "Barbell curl",
      "Plank",
      "Push-up",
    ]);
  });

  it("shows a rank lost before a larger move", () => {
    const db = exampleDb();
    const sets = loadRankingViews(db)
      .sets.filter(({ set }) => set.exercise === "Push-up")
      .map(({ id }) => id);
    const view = cardView(db, {
      kind: "marks",
      change: { date: "2026-03-30", exercise: "Push-up", sets },
    });
    expect(names(view?.moves)).toEqual([overall, "Push-up", "Chest"]);
    expect(view?.moves[1]?.after).toBe(fr.marks.unranked);
    expect(view?.more).toEqual([]);
  });
});
