import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { EXAMPLES_DIR } from "../test-support/paths.ts";
import {
  PART_FILES,
  cellId,
  cellsText,
  partCells,
  plainNumber,
} from "./cells.ts";
import { FILES, STORED_FILES, type StoredFile } from "./enums.ts";
import {
  checkReferenceUpdate,
  memorySource,
  readReferenceFiles,
} from "./files.ts";
import type { ReferenceParts } from "./types.ts";

const data = readReferenceFiles(EXAMPLES_DIR);
const examples: ReferenceParts = {
  exercises: data.exercises,
  exerciseNames: data.exerciseNames,
  loadRules: data.loadRules,
  emptyWeights: data.emptyWeights,
  standards: data.standards,
  percentileAnchors: data.percentileAnchors,
  scale: { scale: data.scale, emblems: data.emblems },
};

const partOf = (file: StoredFile) =>
  (Object.keys(PART_FILES) as (keyof ReferenceParts)[]).find(
    (key) => PART_FILES[key] === file,
  ) ?? "exercises";

/** Reads a file's text alone, as a file sent to the site. */
function readBack(
  file: StoredFile,
  text: string,
  saved: ReferenceParts = examples,
) {
  const update = checkReferenceUpdate(memorySource(new Map([[file, text]])), {
    ...saved,
    [partOf(file)]: undefined,
  });
  expect(update.refused.get(file)).toBeUndefined();
  return update.accepted[partOf(file)];
}

describe("plainNumber", () => {
  it("writes numbers the CSV reader accepts", () => {
    expect(plainNumber(82.5)).toBe("82.5");
    expect(plainNumber(0)).toBe("0");
    expect(plainNumber(-3)).toBe("-3");
    expect(plainNumber(0.0000001)).toBe("0.0000001");
    expect(plainNumber(1.25e-8)).toBe("0.0000000125");
    expect(plainNumber(1e21)).toBe("1000000000000000000000");
    expect(plainNumber(1.5e22)).toBe("15000000000000000000000");
  });

  it("gives back the same number when read", () => {
    for (const n of [0.0000001, 1.25e-8, 1e21, 123.456, 7.6]) {
      expect(Number(plainNumber(n))).toBe(n);
    }
  });
});

describe("cellsText", () => {
  it.each(STORED_FILES)(
    "writes %s so that it reads back to the same data",
    (file) => {
      const text = cellsText(file, partCells(file, examples));
      expect(readBack(file, text)).toEqual(examples[partOf(file)]);
    },
  );

  it.each(STORED_FILES)("writes %s again to the same text", (file) => {
    const text = cellsText(file, partCells(file, examples));
    const again = { ...examples, [partOf(file)]: readBack(file, text) };
    expect(cellsText(file, partCells(file, again))).toBe(text);
  });

  it.each([
    FILES.exercises,
    FILES.exerciseNames,
    FILES.loadRules,
    FILES.emptyWeights,
    FILES.standards,
  ])("writes %s exactly as the example file", (file) => {
    expect(cellsText(file, partCells(file, examples))).toBe(
      readFileSync(join(EXAMPLES_DIR, file), "utf8"),
    );
  });

  it("quotes a name holding a comma or a double quote", () => {
    const parts: ReferenceParts = {
      emptyWeights: new Map([
        ['Bar, "long"', 20],
        ["EZ bar", 8.5],
      ]),
    };
    const text = cellsText(
      FILES.emptyWeights,
      partCells(FILES.emptyWeights, parts),
    );
    expect(text).toBe('equipment,weight_kg\n"Bar, ""long""",20\nEZ bar,8.5\n');
    expect(readBack(FILES.emptyWeights, text)).toEqual(parts.emptyWeights);
  });

  it("writes a tiny threshold without an exponent", () => {
    const parts: ReferenceParts = {
      standards: new Map([
        [
          "plank",
          [
            { bodyweight: 60, thresholds: [0.0000001, 1] },
            { bodyweight: 80, thresholds: [0.0000002, 2] },
          ],
        ],
      ]),
    };
    const text = cellsText(FILES.standards, partCells(FILES.standards, parts));
    expect(text).toContain("plank,60,0.0000001,1\n");
    expect(
      readBack(FILES.standards, text, { percentileAnchors: [0, 50, 100] }),
    ).toEqual(parts.standards);
  });

  it("writes a level scale and a ceiling of null", () => {
    const parts: ReferenceParts = {
      scale: {
        scale: {
          basis: "level",
          levels: [{ divisions: ["Low 1", "Low 2"] }, { divisions: ["High"] }],
          top: "Top",
        },
        emblems: new Map([
          ["Top", { color: "#ffcc00", dots: 3, family: null }],
        ]),
      },
    };
    const text = cellsText(FILES.scale, partCells(FILES.scale, parts));
    expect(readBack(FILES.scale, text)).toEqual(parts.scale);
    const cells = partCells(FILES.scale, examples);
    expect(cells.get(cellId("ceiling", "", ""))).toBeNull();
    expect(cells.get(cellId("ranks", "0", "name"))).toBe("Iron 1");
  });

  it("gives no cells for a file that is not loaded", () => {
    for (const file of STORED_FILES) expect(partCells(file, {}).size).toBe(0);
  });
});
