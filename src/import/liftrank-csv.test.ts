import { describe, expect, it } from "vitest";
import { EXAMPLES_DIR } from "../test-support/paths.ts";
import { parseLiftrankCsv } from "./liftrank-csv.ts";
import { ImportError } from "./types.ts";
import { parseWorkoutFile, readWorkoutFile } from "./workouts.ts";

const problems = (run: () => unknown): readonly string[] => {
  try {
    run();
  } catch (error) {
    if (error instanceof ImportError) return error.problems;
    throw error;
  }
  return [];
};

describe("parseLiftrankCsv", () => {
  it("reads the example file", () => {
    const sets = readWorkoutFile(`${EXAMPLES_DIR}/liftrank-workouts.csv`);
    expect(sets).toHaveLength(5);
    expect(sets[0]).toEqual({
      source: "liftrank",
      startedAt: "2026-02-20T00:00",
      exercise: "Bench press",
      setNumber: 1,
      position: 0,
      warmup: true,
      load: 40,
      reps: 10,
      rir: null,
      duration: null,
    });
    expect(sets[4]).toMatchObject({
      exercise: "Plank",
      setNumber: 1,
      warmup: false,
      load: null,
      duration: 60,
    });
  });

  it("needs only the date and the exercise, and numbers the sets in order", () => {
    const sets = parseLiftrankCsv(
      "notes.csv",
      "exercise,date,reps,comment\nCurl,2026-10-11 18:30,10,easy\nCurl,2026-10-11 18:30,9,\nCurl,2026-10-13T07:05,8,\n",
    );
    expect(sets.map((s) => [s.startedAt, s.setNumber, s.reps])).toEqual([
      ["2026-10-11T18:30", 1, 10],
      ["2026-10-11T18:30", 2, 9],
      ["2026-10-13T07:05", 1, 8],
    ]);
    expect(sets[0]?.load).toBeNull();
  });

  it("follows the highest set number when some are given", () => {
    const sets = parseLiftrankCsv(
      "notes.csv",
      "date,exercise,set\n2026-10-11,Curl,3\n2026-10-11,Curl,\n2026-10-11,Row,\n",
    );
    expect(sets.map((s) => s.setNumber)).toEqual([3, 4, 1]);
  });

  it("keeps 0 apart from an empty cell", () => {
    const [set] = parseLiftrankCsv(
      "notes.csv",
      "date,exercise,load_kg,reps,rir\n2026-10-11,Curl,0,10,0\n",
    );
    expect(set).toMatchObject({ load: 0, reps: 10, rir: 0 });
  });

  it("reports every problem with its line, and stores nothing", () => {
    expect(
      problems(() =>
        parseLiftrankCsv(
          "notes.csv",
          [
            "date,exercise,set,reps,rir,warmup",
            "2026-02-30,Curl,1,10,,",
            "2026-10-11 25:00,Curl,1,10,,",
            "2026-10-11,,1,10,,",
            "2026-10-11,Curl,1.5,ten,-1,yes",
            "2026-10-11,Curl,1,10,,",
            "2026-10-11,Curl,1,8,,",
          ].join("\n"),
        ),
      ),
    ).toEqual([
      'notes.csv line 2: date: unrecognized date "2026-02-30", expected like "2026-10-11" or "2026-10-11 18:30"',
      'notes.csv line 3: date: unrecognized date "2026-10-11 25:00", expected like "2026-10-11" or "2026-10-11 18:30"',
      "notes.csv line 4: exercise: must not be empty",
      "notes.csv line 5: set: expected a whole number",
      "notes.csv line 5: reps: expected a number",
      "notes.csv line 5: rir: must not be negative",
      "notes.csv line 5: warmup: expected true, false or empty",
      "notes.csv line 7: same session, exercise and set number as line 6",
    ]);
  });

  it("reports missing and repeated columns", () => {
    expect(
      problems(() => parseLiftrankCsv("notes.csv", "date,reps,reps\n")),
    ).toEqual([
      "notes.csv: missing column(s) exercise",
      "notes.csv: repeated column(s) reps",
    ]);
  });

  it("refuses a negative load and accepts 0", () => {
    const file = (load: string) =>
      `date,exercise,load_kg,reps\n2026-10-11,Curl,${load},10\n`;
    expect(problems(() => parseLiftrankCsv("notes.csv", file("-20")))).toEqual([
      "notes.csv line 2: load_kg: must not be negative",
    ]);
    expect(parseLiftrankCsv("notes.csv", file("0"))[0]?.load).toBe(0);
  });
});

describe("parseWorkoutFile", () => {
  it("tells a Hevy export from a Liftrank CSV by the header", () => {
    expect(
      readWorkoutFile(`${EXAMPLES_DIR}/hevy-workouts.csv`)[0]?.source,
    ).toBe("hevy");
    expect(
      parseWorkoutFile("notes.csv", "date,exercise\n2026-10-11,Curl\n")[0]
        ?.source,
    ).toBe("liftrank");
  });

  it("names both formats when it knows neither", () => {
    expect(problems(() => parseWorkoutFile("other.csv", "day,lift\n"))).toEqual(
      [
        "other.csv: unknown format, expected a Hevy export (column exercise_title) or a Liftrank CSV (columns date, exercise)",
      ],
    );
  });
});
