import { describe, expect, it } from "vitest";
import { ImportError } from "../import/types.ts";
import { EXAMPLES_DIR } from "../test-support/paths.ts";
import { parseHevyExport, readHevyExportFile } from "./export.ts";

const HEADER =
  '"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_kg","reps","distance_km","duration_seconds","rpe"';

interface Cells {
  start?: string;
  exercise?: string;
  index?: string;
  type?: string;
  weight?: string;
  reps?: string;
  duration?: string;
  rpe?: string;
}

/** One CSV line in Hevy's column order, with a valid set unless told otherwise. */
const line = (c: Cells = {}) =>
  [
    "Workout",
    c.start ?? "2 mars 2026, 18:00",
    "2 mars 2026, 19:00",
    "",
    c.exercise ?? "Bench Press (Barbell)",
    "",
    "",
    c.index ?? "0",
    c.type ?? "normal",
    c.weight ?? "60",
    c.reps ?? "8",
    "",
    c.duration ?? "",
    c.rpe ?? "",
  ]
    .map((cell) => `"${cell}"`)
    .join(",");

const csv = (...lines: string[]) => [HEADER, ...lines].join("\n");

function problemsOf(text: string) {
  try {
    parseHevyExport("export.csv", text);
  } catch (error) {
    if (error instanceof ImportError) return error.problems;
    throw error;
  }
  throw new Error("expected the export to be rejected");
}

describe("parseHevyExport", () => {
  it("reads the example export", () => {
    const sets = readHevyExportFile(`${EXAMPLES_DIR}/hevy-workouts.csv`);

    expect(sets).toHaveLength(8);
    expect(sets[0]).toEqual({
      source: "hevy",
      startedAt: "2026-03-02T18:00",
      exercise: "Bench Press (Barbell)",
      setNumber: 0,
      position: 0,
      warmup: true,
      load: 40,
      reps: 10,
      rir: null,
      duration: null,
    });
    // Position follows the file, and the time of day keeps its leading zero.
    expect(sets.map((s) => s.position)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(sets[5]?.startedAt).toBe("2026-03-04T07:30");
  });

  it("turns RPE into repetitions in reserve", () => {
    const sets = parseHevyExport(
      "export.csv",
      csv(
        line({ index: "0", rpe: "8" }),
        line({ index: "1", rpe: "9.5" }),
        line({ index: "2", rpe: "10" }),
        line({ index: "3", rpe: "" }),
      ),
    );
    expect(sets.map((s) => s.rir)).toEqual([2, 0.5, 0, null]);
  });

  it("keeps an empty cell as missing and 0 as a value", () => {
    const [set] = parseHevyExport(
      "export.csv",
      csv(line({ weight: "", reps: "0", duration: "45" })),
    );
    expect(set).toMatchObject({ load: null, reps: 0, duration: 45 });
    const [zero] = parseHevyExport("export.csv", csv(line({ weight: "0" })));
    expect(zero?.load).toBe(0);
  });

  it("marks only warm-up sets", () => {
    const sets = parseHevyExport(
      "export.csv",
      csv(
        ...["warmup", "normal", "failure", "dropset"].map((type, i) =>
          line({ type, index: String(i) }),
        ),
      ),
    );
    expect(sets.map((s) => s.warmup)).toEqual([true, false, false, false]);
  });

  it("accepts extra columns and a different column order", () => {
    const text = [
      "reps,start_time,exercise_title,set_index,set_type,weight_kg,rpe,duration_seconds,new_column",
      '8,"2 mars 2026, 18:00",Squat,0,normal,100,,,x',
    ].join("\n");
    expect(parseHevyExport("export.csv", text)).toHaveLength(1);
  });

  it("returns nothing for an export without sets", () => {
    expect(parseHevyExport("export.csv", csv())).toEqual([]);
  });

  it("reports a missing column", () => {
    const text = HEADER.replace('"rpe"', '"effort"') + "\n";
    expect(problemsOf(text)).toEqual(["export.csv: missing column(s) rpe"]);
  });

  it("reports every bad cell with its line", () => {
    const problems = problemsOf(
      csv(
        line({ start: "2026-03-02" }),
        line({ type: "superset" }),
        line({ reps: "8.5" }),
        line({ rpe: "11" }),
        line({ weight: "abc" }),
        line({ index: "-1" }),
        line({ exercise: "" }),
        line({ weight: "-20" }),
      ),
    );
    expect(problems).toEqual([
      'export.csv line 2: start_time: unrecognized date and time "2026-03-02", expected like "1 nov. 2026, 11:26" or "1 Nov 2026, 11:26"',
      "export.csv line 3: set_type: unknown set type",
      "export.csv line 4: reps: expected a whole number",
      "export.csv line 5: rpe: must be from 0 to 10",
      "export.csv line 6: weight_kg: expected a number",
      "export.csv line 7: set_index: must be at least 0",
      "export.csv line 8: exercise_title: must not be empty",
      "export.csv line 9: weight_kg: must not be negative",
    ]);
  });

  it("rejects a set repeated within one file", () => {
    expect(problemsOf(csv(line(), line()))).toEqual([
      "export.csv line 3: same session, exercise and set number as line 2",
    ]);
  });

  it("reports a file that cannot be read", () => {
    expect(() => readHevyExportFile("/nonexistent/export.csv")).toThrow(
      ImportError,
    );
  });
});
