import {
  cpSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { EXAMPLES_DIR as VALID_DIR } from "../test-support/paths.ts";
import {
  checkReferenceParts,
  checkReferenceUpdate,
  memorySource,
  readReferenceFiles,
} from "./files.ts";
import {
  ReferenceDataError,
  type ReferenceData,
  type ReferenceParts,
} from "./types.ts";

const created: string[] = [];
afterEach(() => {
  for (const dir of created.splice(0)) rmSync(dir, { recursive: true });
});

/** Copies the valid fixture, then replaces (string) or deletes (null) files. */
function variant(edits: Record<string, string | null>) {
  const dir = mkdtempSync(join(tmpdir(), "liftrank-ref-"));
  created.push(dir);
  cpSync(VALID_DIR, dir, { recursive: true });
  for (const [file, content] of Object.entries(edits)) {
    if (content === null) unlinkSync(join(dir, file));
    else writeFileSync(join(dir, file), content);
  }
  return dir;
}

function problemsOf(dir: string) {
  try {
    readReferenceFiles(dir);
  } catch (error) {
    if (error instanceof ReferenceDataError) return error.problems;
    throw error;
  }
  throw new Error("expected the reference files to be rejected");
}

describe("readReferenceFiles", () => {
  it("reads the valid example", () => {
    const data = readReferenceFiles(VALID_DIR);

    expect([...data.exercises.keys()]).toEqual([
      "Bench press",
      "Barbell curl",
      "Push-up",
      "Plank",
      "Running",
      "Assisted pull-up",
    ]);
    // An empty measure means cardio, and an empty standard means none applies.
    expect(data.exercises.get("Running")).toEqual({
      name: "Running",
      muscle: "Cardio",
      standard: "",
      measure: null,
      mapping: "none",
    });
    expect(data.exerciseNames).toContainEqual({
      source: "hevy",
      name: "Bench Press (Barbell)",
      exercise: "Bench press",
    });
    expect(data.loadRules).toEqual([
      {
        exercise: "Barbell curl",
        from: "2026-01-01",
        until: "2026-03-31",
        entry: { kind: "add_empty_weight", equipment: "EZ bar" },
      },
      {
        exercise: "Barbell curl",
        from: "2026-04-01",
        until: null,
        entry: { kind: "as_entered" },
      },
      {
        exercise: "Bench press",
        from: "2025-12-01",
        until: "2025-12-31",
        entry: { kind: "not_comparable", comment: "Machine not recorded" },
      },
      {
        exercise: "Assisted pull-up",
        from: "2026-01-01",
        until: null,
        entry: { kind: "not_comparable", comment: "Assisted exercise" },
      },
    ]);
    // A weight of 0 is a real value, not a missing one.
    expect(data.emptyWeights.get("Training bar")).toBe(0);
    expect(data.standards.get("bench-press")).toEqual([
      { bodyweight: 60, thresholds: [30, 45, 65, 90, 115] },
      { bodyweight: 80, thresholds: [40, 60, 85, 115, 145] },
    ]);
    expect(data.percentileAnchors).toEqual([0, 8, 25, 55, 85, 97]);
    expect(data.scale.basis).toBe("percentile");
    expect(data.bodyweights).toEqual([{ date: "2026-01-01", bodyweight: 70 }]);
  });

  it("accepts a level scale", () => {
    const data = readReferenceFiles(
      variant({
        "scale.json": JSON.stringify({
          basis: "level",
          levels: [{ divisions: ["I-1", "I-2"] }, { divisions: ["II-1"] }],
          top: "Top",
        }),
      }),
    );
    expect(data.scale).toEqual({
      basis: "level",
      levels: [{ divisions: ["I-1", "I-2"] }, { divisions: ["II-1"] }],
      top: "Top",
    });
  });

  it("reads the emblem fields of the scale file", () => {
    const data = readReferenceFiles(
      variant({
        "scale.json": JSON.stringify({
          basis: "level",
          levels: [{ divisions: ["I-1", "I-2"] }, { divisions: ["II-1"] }],
          top: "Top",
          colors: { "I-1": "#a8693a", Top: "#F5C400" },
          dots: { Top: 8, "I-2": 2 },
          families: { "I-1": "I", "I-2": "I" },
        }),
      }),
    );
    // The scale the ranking reads carries none of them.
    expect(data.scale).toEqual({
      basis: "level",
      levels: [{ divisions: ["I-1", "I-2"] }, { divisions: ["II-1"] }],
      top: "Top",
    });
    expect([...data.emblems]).toEqual([
      ["I-1", { color: "#a8693a", dots: null, family: "I" }],
      ["Top", { color: "#F5C400", dots: 8, family: null }],
      ["I-2", { color: null, dots: 2, family: "I" }],
    ]);
  });

  it("has no emblem when the scale file declares none", () => {
    const data = readReferenceFiles(
      variant({
        "scale.json": JSON.stringify({
          basis: "percentile",
          ceiling: null,
          ranks: [{ name: "Bronze", share: 100 }],
        }),
      }),
    );
    expect(data.emblems.size).toBe(0);
  });

  it("refuses a colour that is not #rrggbb, dots out of range and unknown ranks", () => {
    const scaleProblems = (extra: object) =>
      problemsOf(
        variant({
          "scale.json": JSON.stringify({
            basis: "percentile",
            ceiling: null,
            ranks: [{ name: "Bronze", share: 100 }],
            ...extra,
          }),
        }),
      );
    expect(scaleProblems({ colors: { Bronze: "brown" } }).join()).toContain(
      "expected a colour written #rrggbb",
    );
    expect(scaleProblems({ dots: { Bronze: 13 } })).not.toEqual([]);
    expect(scaleProblems({ dots: { Bronze: 0 } })).not.toEqual([]);
    expect(scaleProblems({ colors: { Gold: "#d4a017" } })).toEqual([
      'scale.json: colors: "Gold" is not a rank of the scale',
    ]);
    expect(scaleProblems({ dots: { Gold: 3 } })).toEqual([
      'scale.json: dots: "Gold" is not a rank of the scale',
    ]);
    expect(scaleProblems({ families: { Gold: "Gold" } })).toEqual([
      'scale.json: families: "Gold" is not a rank of the scale',
    ]);
    expect(scaleProblems({ families: { Bronze: "" } })).not.toEqual([]);
  });

  it("refuses a family whose ranks are not next to each other", () => {
    const scaleFile = (families: object) =>
      variant({
        "scale.json": JSON.stringify({
          basis: "level",
          levels: [{ divisions: ["I-1", "I-2"] }, { divisions: ["II-1"] }],
          top: "Top",
          families,
        }),
      });
    expect(() =>
      readReferenceFiles(scaleFile({ "I-1": "I", "I-2": "I", "II-1": "II" })),
    ).not.toThrow();
    // A rank left without a family also splits the run.
    expect(problemsOf(scaleFile({ "I-1": "I", Top: "I" }))).toEqual([
      'scale.json: families: the ranks of "I" are not next to each other',
    ]);
    expect(
      problemsOf(scaleFile({ "I-1": "I", "I-2": "II", "II-1": "I" })),
    ).toEqual([
      'scale.json: families: the ranks of "I" are not next to each other',
    ]);
  });

  it("accepts an instance without standards", () => {
    const data = readReferenceFiles(
      variant({ "thresholds.csv": null, "percentile-anchors.json": null }),
    );
    expect(data.standards.size).toBe(0);
    expect(data.percentileAnchors).toEqual([]);
  });

  it("accepts an instance without exercise names", () => {
    const data = readReferenceFiles(variant({ "exercise-names.csv": null }));
    expect(data.exerciseNames).toEqual([]);
  });

  it("allows one name for two sources and rejects it twice for one", () => {
    const header = "source,name,exercise\n";
    const data = readReferenceFiles(
      variant({
        "exercise-names.csv": `${header}hevy,Squat,Plank\nother,Squat,Plank\n`,
      }),
    );
    expect(data.exerciseNames).toHaveLength(2);
    expect(
      problemsOf(
        variant({
          "exercise-names.csv": `${header}hevy,Squat,Plank\nhevy,Squat,Plank\n`,
        }),
      ),
    ).toEqual([
      'exercise-names.csv: name "Squat" of source "hevy" appears twice',
    ]);
  });

  it("rejects a name for an exercise missing from the catalog", () => {
    expect(
      problemsOf(
        variant({
          "exercise-names.csv": "source,name,exercise\nhevy,Squat,Squat\n",
        }),
      ),
    ).toEqual(['exercise-names.csv: exercise "Squat" is not in exercises.csv']);
  });

  it("strips a byte order mark and tolerates Windows line endings", () => {
    const data = readReferenceFiles(
      variant({
        "empty-weights.csv": "﻿equipment,weight_kg\r\nEZ bar,8\r\n",
      }),
    );
    expect(data.emptyWeights.get("EZ bar")).toBe(8);
  });

  it("rejects an empty cell where a number is expected, instead of reading 0", () => {
    expect(
      problemsOf(
        variant({ "empty-weights.csv": "equipment,weight_kg\nEZ bar,\n" }),
      ),
    ).toEqual(["empty-weights.csv line 2: weight_kg: expected a number"]);
  });

  it("names the file and the line of each problem", () => {
    const problems = problemsOf(
      variant({
        "exercises.csv":
          "name,muscle,standard,measure,mapping\nBench press,Chest,bench-press,1rm,exact\nSquat,Legs,squat,max,exact\n",
        "load-rules.csv":
          "exercise,from,until,entry,equipment,comment\nBench press,2026-02-30,,as_entered,,\n",
      }),
    );
    expect(problems).toHaveLength(2);
    expect(problems[0]).toMatch(/^exercises\.csv line 3: measure:/);
    expect(problems[1]).toMatch(/^load-rules\.csv line 2: from: /);
  });

  it("rejects missing, unknown and repeated columns", () => {
    expect(
      problemsOf(
        variant({
          "exercises.csv": "name,muscle,standard,measure,mapping,extra\n",
        }),
      ),
    ).toEqual(["exercises.csv: unknown column(s) extra"]);
    expect(
      problemsOf(
        variant({ "exercises.csv": "name,muscle,standard,measure\n" }),
      ),
    ).toEqual(["exercises.csv: missing column(s) mapping"]);
  });

  it("rejects load rule fields that do not match the entry kind", () => {
    const header = "exercise,from,until,entry,equipment,comment\n";
    const problems = problemsOf(
      variant({
        "load-rules.csv":
          header +
          "Barbell curl,2026-01-01,,add_empty_weight,,\n" +
          "Barbell curl,2026-01-01,,as_entered,EZ bar,\n" +
          "Barbell curl,2026-01-01,,as_entered,,note\n" +
          "Barbell curl,2026-02-01,2026-01-01,as_entered,,\n",
      }),
    );
    expect(problems).toEqual([
      "load-rules.csv line 2: equipment: required for add_empty_weight",
      "load-rules.csv line 3: equipment: only allowed for add_empty_weight",
      "load-rules.csv line 4: comment: only allowed for not_comparable",
      "load-rules.csv line 5: until: must not be before `from`",
    ]);
  });

  it("rejects duplicates and rules for unknown exercises", () => {
    const problems = problemsOf(
      variant({
        "exercises.csv":
          "name,muscle,standard,measure,mapping\nPlank,Abs,plank,time,exact\nPlank,Abs,plank,time,exact\n",
        "empty-weights.csv": "equipment,weight_kg\nEZ bar,8\nEZ bar,9\n",
        "load-rules.csv":
          "exercise,from,until,entry,equipment,comment\nSquat,2026-01-01,,as_entered,,\n",
      }),
    );
    expect(problems).toEqual([
      'exercises.csv: exercise "Plank" appears twice',
      'empty-weights.csv: equipment "EZ bar" appears twice',
      'load-rules.csv: exercise "Squat" is not in exercises.csv',
      'exercise-names.csv: exercise "Bench press" is not in exercises.csv',
      'exercise-names.csv: exercise "Push-up" is not in exercises.csv',
      'exercise-names.csv: exercise "Barbell curl" is not in exercises.csv',
      'exercise-names.csv: exercise "Assisted pull-up" is not in exercises.csv',
    ]);
  });

  it("checks the standards against each other and against the anchors", () => {
    expect(
      problemsOf(variant({ "percentile-anchors.json": "[0, 8, 25, 55]" })),
    ).toEqual([
      "percentile-anchors.json: has 4 values, expected 6 (one more than the 5 levels of thresholds.csv)",
    ]);
    expect(problemsOf(variant({ "percentile-anchors.json": null }))).toEqual([
      "percentile-anchors.json: required together with thresholds.csv",
    ]);
    expect(problemsOf(variant({ "thresholds.csv": null }))).toEqual([
      "thresholds.csv: required together with percentile-anchors.json",
    ]);
    expect(
      problemsOf(
        variant({
          "thresholds.csv":
            "standard,bodyweight,level_1,level_2\nplank,60,20,40\nplank,60,21,41\nsquat,80,50,70\n",
          "percentile-anchors.json": "[0, 10, 50]",
        }),
      ),
    ).toEqual([
      'thresholds.csv line 3: standard "plank" already has body weight 60',
      'thresholds.csv: standard "plank" needs at least two body weights',
      'thresholds.csv: standard "squat" needs at least two body weights',
    ]);
  });

  it("rejects levels that do not rise", () => {
    expect(
      problemsOf(
        variant({
          "thresholds.csv":
            "standard,bodyweight,level_1,level_2,level_3\nplank,60,20,40,60\nplank,80,30,30,20\n",
          "percentile-anchors.json": "[0, 10, 50, 90]",
        }),
      ),
    ).toEqual([
      "thresholds.csv line 3: level_2 (30) must be greater than level_1 (30)",
      "thresholds.csv line 3: level_3 (20) must be greater than level_2 (30)",
      'thresholds.csv: standard "plank" needs at least two body weights',
    ]);
  });

  it("rejects standards with a level column missing from the sequence", () => {
    expect(
      problemsOf(
        variant({
          "thresholds.csv":
            "standard,bodyweight,level_1,level_3\nplank,60,20,40\nplank,80,20,40\n",
        }),
      ),
    ).toEqual([
      "thresholds.csv: missing column(s) level_2",
      "thresholds.csv: unknown column(s) level_3",
    ]);
  });

  it("reports a missing file and invalid JSON", () => {
    expect(problemsOf(variant({ "exercises.csv": null }))).toEqual([
      "exercises.csv: file not found",
    ]);
    expect(problemsOf(variant({ "profile.json": "{" }))).toEqual([
      "profile.json: not valid JSON",
    ]);
    expect(
      problemsOf(
        variant({
          "profile.json":
            '{ "bodyweights": [{ "date": "2026-01-01", "bodyweight": 0 }] }',
        }),
      ),
    ).toEqual([
      "profile.json: bodyweights.0.bodyweight: Too small: expected number to be >0",
    ]);
  });

  it("needs a date on every body weight, once per date", () => {
    expect(
      problemsOf(variant({ "profile.json": '{ "bodyweight": 70 }' })),
    ).toEqual([
      'profile.json: bodyweights: expected "bodyweights", a list of { "date": "YYYY-MM-DD", "bodyweight": kg }: every weight needs a date',
      'profile.json: Unrecognized key: "bodyweight"',
    ]);
    expect(
      problemsOf(
        variant({
          "profile.json":
            '{ "bodyweights": [{ "date": "2026-01-01", "bodyweight": 70 }, { "date": "2026-01-01", "bodyweight": 71 }] }',
        }),
      ),
    ).toEqual(["profile.json: bodyweights: date 2026-01-01 appears twice"]);
  });

  it("reads the body weights sorted by date, and none without the file", () => {
    const data = readReferenceFiles(
      variant({
        "profile.json":
          '{ "bodyweights": [{ "date": "2026-03-01", "bodyweight": 72 }, { "date": "2026-01-01", "bodyweight": 70 }] }',
      }),
    );
    expect(data.bodyweights.map((w) => w.date)).toEqual([
      "2026-01-01",
      "2026-03-01",
    ]);
    expect(
      readReferenceFiles(variant({ "profile.json": null })).bodyweights,
    ).toEqual([]);
  });
});

/** The data of every example file, as the database hands it back. */
const partsOf = (data: ReferenceData): ReferenceParts => ({
  exercises: data.exercises,
  exerciseNames: data.exerciseNames,
  loadRules: data.loadRules,
  emptyWeights: data.emptyWeights,
  standards: data.standards,
  percentileAnchors: data.percentileAnchors,
  scale: { scale: data.scale, emblems: data.emblems },
});
const saved = () => partsOf(readReferenceFiles(VALID_DIR));

describe("checkReferenceUpdate", () => {
  const example = (file: string) => readFileSync(join(VALID_DIR, file), "utf8");
  const sent = (files: Record<string, string>) =>
    memorySource(new Map(Object.entries(files)));
  const withDip = `${example("exercises.csv")}Dip,Triceps,dip,reps,exact\n`;

  it("accepts the files sent and leaves the others out", () => {
    const names = `${example("exercise-names.csv")}hevy,Push Up (Knees),Push-up\n`;
    const update = checkReferenceUpdate(
      sent({ "exercise-names.csv": names }),
      saved(),
    );
    expect(update.refused).toEqual(new Map());
    expect(Object.keys(update.accepted)).toEqual(["exerciseNames"]);
    expect(update.accepted.exerciseNames?.at(-1)).toEqual({
      source: "hevy",
      name: "Push Up (Knees)",
      exercise: "Push-up",
    });
    expect(update.bodyweights).toBeUndefined();
  });

  it("refuses a faulty file alone", () => {
    const update = checkReferenceUpdate(
      sent({
        "exercises.csv": withDip,
        "empty-weights.csv": "equipment,weight_kg\nEZ bar,8\nEZ bar,9\n",
      }),
      saved(),
    );
    expect(update.accepted.exercises?.has("Dip")).toBe(true);
    expect(update.accepted.emptyWeights).toBeUndefined();
    expect(update.refused).toEqual(
      new Map([
        [
          "empty-weights.csv",
          ['empty-weights.csv: equipment "EZ bar" appears twice'],
        ],
      ]),
    );
  });

  it("accepts a new exercise and its name sent together", () => {
    const update = checkReferenceUpdate(
      sent({
        "exercises.csv": withDip,
        "exercise-names.csv": `${example("exercise-names.csv")}hevy,Dips,Dip\n`,
      }),
      saved(),
    );
    expect(update.refused).toEqual(new Map());
    expect(update.accepted.exerciseNames?.at(-1)?.exercise).toBe("Dip");
  });

  it("checks a file against the saved version of a refused one", () => {
    const update = checkReferenceUpdate(
      sent({
        "exercises.csv": `${withDip}Ring row,Back,ring-row,weight,exact\n`,
        "exercise-names.csv": `${example("exercise-names.csv")}hevy,Dips,Dip\n`,
      }),
      saved(),
    );
    expect(update.accepted).toEqual({});
    expect([...update.refused.keys()]).toEqual([
      "exercises.csv",
      "exercise-names.csv",
    ]);
    expect(update.refused.get("exercise-names.csv")).toEqual([
      'exercise-names.csv: exercise "Dip" is not in exercises.csv',
    ]);
  });

  it("refuses an exercise list that drops an exercise the saved files use", () => {
    const withoutCurl = example("exercises.csv")
      .split("\n")
      .filter((line) => !line.startsWith("Barbell curl,"))
      .join("\n");
    const update = checkReferenceUpdate(
      sent({ "exercises.csv": withoutCurl }),
      saved(),
    );
    expect(update.accepted).toEqual({});
    expect(update.refused.get("exercises.csv")).toEqual([
      'exercises.csv: exercise "Barbell curl" is missing, but the saved load-rules.csv uses it',
      'exercises.csv: exercise "Barbell curl" is missing, but the saved exercise-names.csv uses it',
    ]);
  });

  it("accepts a single required file on an empty instance", () => {
    const update = checkReferenceUpdate(
      sent({ "exercises.csv": example("exercises.csv") }),
      {},
    );
    expect(update.refused).toEqual(new Map());
    expect(update.accepted.exercises?.size).toBeGreaterThan(0);
  });

  it("refuses load rules for exercises that are not loaded yet", () => {
    const update = checkReferenceUpdate(
      sent({ "load-rules.csv": example("load-rules.csv") }),
      {},
    );
    expect(update.accepted).toEqual({});
    expect(update.refused.get("load-rules.csv")?.[0]).toBe(
      'load-rules.csv: exercise "Barbell curl" is not in exercises.csv',
    );
  });

  it("needs the thresholds and the anchors together, sent or saved", () => {
    const thresholds = example("thresholds.csv");
    const anchors = example("percentile-anchors.json");
    expect(
      checkReferenceUpdate(sent({ "thresholds.csv": thresholds }), {}).refused,
    ).toEqual(
      new Map([
        [
          "thresholds.csv",
          [
            "thresholds.csv: needs percentile-anchors.json, sent with it or already loaded",
          ],
        ],
      ]),
    );
    expect(
      checkReferenceUpdate(sent({ "percentile-anchors.json": anchors }), {})
        .refused,
    ).toEqual(
      new Map([
        [
          "percentile-anchors.json",
          [
            "percentile-anchors.json: needs thresholds.csv, sent with it or already loaded",
          ],
        ],
      ]),
    );
    const both = checkReferenceUpdate(
      sent({
        "thresholds.csv": thresholds,
        "percentile-anchors.json": anchors,
      }),
      {},
    );
    expect(both.refused).toEqual(new Map());
    expect(Object.keys(both.accepted).sort()).toEqual([
      "percentileAnchors",
      "standards",
    ]);
    expect(
      Object.keys(
        checkReferenceUpdate(sent({ "thresholds.csv": thresholds }), saved())
          .accepted,
      ),
    ).toEqual(["standards"]);
  });

  it("refuses anchors whose count does not match the saved levels", () => {
    const update = checkReferenceUpdate(
      sent({ "percentile-anchors.json": "[0, 8, 25, 55]" }),
      saved(),
    );
    expect(update.accepted).toEqual({});
    expect(update.refused.get("percentile-anchors.json")).toEqual([
      "percentile-anchors.json: has 4 values, expected 6 (one more than the 5 levels of thresholds.csv)",
    ]);
  });

  it("reads the body weights of profile.json, sorted by date", () => {
    const update = checkReferenceUpdate(
      sent({
        "profile.json":
          '{"bodyweights": [{"date": "2026-02-01", "bodyweight": 81}, {"date": "2026-01-01", "bodyweight": 80}]}',
      }),
      saved(),
    );
    expect(update.accepted).toEqual({});
    expect(update.bodyweights).toEqual([
      { date: "2026-01-01", bodyweight: 80 },
      { date: "2026-02-01", bodyweight: 81 },
    ]);
  });
});

describe("checkReferenceParts", () => {
  it("accepts data that agrees with the saved data", () => {
    const { exercises, loadRules } = readReferenceFiles(VALID_DIR);
    const checked = checkReferenceParts({ exercises, loadRules }, saved());
    expect(checked.refused).toEqual(new Map());
    expect(checked.accepted).toEqual({ exercises, loadRules });
  });

  it("refuses names and load rules pointing to an exercise that does not exist", () => {
    const rule = saved().loadRules?.[0];
    const name = saved().exerciseNames?.[0];
    if (!rule || !name)
      throw new Error("the examples need a load rule and a name");
    const { emptyWeights } = readReferenceFiles(VALID_DIR);
    const checked = checkReferenceParts(
      {
        loadRules: [{ ...rule, exercise: "Dip" }],
        exerciseNames: [{ ...name, exercise: "Dip" }],
        emptyWeights,
      },
      saved(),
    );
    expect(checked.accepted).toEqual({ emptyWeights });
    expect(checked.refused).toEqual(
      new Map([
        [
          "load-rules.csv",
          ['load-rules.csv: exercise "Dip" is not in exercises.csv'],
        ],
        [
          "exercise-names.csv",
          ['exercise-names.csv: exercise "Dip" is not in exercises.csv'],
        ],
      ]),
    );
  });

  it("refuses exercises that drop one the saved data still uses", () => {
    const exercises = new Map(saved().exercises);
    const [used] = saved().loadRules ?? [];
    if (!used) throw new Error("the examples need a load rule");
    exercises.delete(used.exercise);
    const checked = checkReferenceParts({ exercises }, saved());
    expect(checked.accepted).toEqual({});
    expect(checked.refused.get("exercises.csv")).toContain(
      `exercises.csv: exercise "${used.exercise}" is missing, but the saved load-rules.csv uses it`,
    );
  });

  it("counts the levels of sent thresholds from their rows", () => {
    const standards = new Map([
      [
        "bench",
        [
          { bodyweight: 60, thresholds: [10, 20, 30] },
          { bodyweight: 80, thresholds: [15, 25, 35] },
        ],
      ],
    ]);
    const checked = checkReferenceParts({ standards }, saved());
    expect(checked.accepted).toEqual({});
    expect(checked.refused.get("thresholds.csv")).toEqual([
      "percentile-anchors.json: has 6 values, expected 4 (one more than the 3 levels of thresholds.csv)",
    ]);
    const anchors = [0, 10, 50, 90];
    expect(
      checkReferenceParts({ standards, percentileAnchors: anchors }, saved())
        .refused,
    ).toEqual(new Map());
  });

  it("takes the number of levels when the sent thresholds have no row", () => {
    const checked = checkReferenceParts(
      { standards: new Map(), percentileAnchors: [0, 50, 90] },
      {},
      3,
    );
    expect(checked.refused.get("percentile-anchors.json")).toEqual([
      "percentile-anchors.json: has 3 values, expected 4 (one more than the 3 levels of thresholds.csv)",
    ]);
  });

  it("accepts anchors without thresholds only when typed by hand", () => {
    const anchors = { percentileAnchors: [0, 50, 90] };
    expect(checkReferenceParts(anchors, {}).refused.size).toBe(1);
    const byHand = checkReferenceParts(anchors, {}, undefined, true);
    expect(byHand.refused).toEqual(new Map());
    expect(byHand.accepted).toEqual(anchors);
  });
});
