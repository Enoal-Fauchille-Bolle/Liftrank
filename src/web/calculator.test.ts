import { describe, expect, it } from "vitest";
import {
  addedLoadToReps,
  rankAt,
  type RankingData,
  type WorkoutSet,
} from "../ranking/index.ts";
import { readReferenceFiles } from "../reference/files.ts";
import { EXAMPLES_DIR } from "../test-support/paths.ts";
import {
  buildCalculator,
  calculableExercises,
  calculate,
  EXACT_FIELDS,
  EXACT_KEYS,
  effortAboveCap,
  formKey,
  loadHint,
  parseInputs,
  setCalculatorPath,
  type FormValues,
  type Inputs,
  quantityChart,
} from "./calculator.ts";

const reference = readReferenceFiles(EXAMPLES_DIR);

// With the conversion of added load, as the site loads it.
const data = (sets: readonly WorkoutSet[]): RankingData => ({
  ...reference,
  sets,
  convertAddedLoad: addedLoadToReps,
});

const set = (
  date: string,
  exercise: string,
  overrides: Partial<WorkoutSet> = {},
): WorkoutSet => ({
  date,
  exercise,
  load: null,
  reps: null,
  rir: null,
  duration: null,
  warmup: false,
  ...overrides,
});

const SETS = [
  set("2026-03-02", "Bench press", { load: 40, reps: 10, warmup: true }),
  set("2026-03-02", "Bench press", { load: 60, reps: 8, rir: 2 }),
  set("2026-03-02", "Push-up", { reps: 15, rir: 3 }),
  set("2026-03-04", "Plank", { duration: 75 }),
  set("2026-03-04", "Barbell curl", { load: 30, reps: 10, rir: 4 }),
];

const values = (overrides: Partial<FormValues>): FormValues => ({
  load: "",
  added: "",
  reps: "",
  effort: "",
  e1rm: "",
  duration: "",
  bodyweight: "70",
  ...overrides,
});

const ready = (view: ReturnType<typeof buildCalculator>) => {
  if (view.state !== "ready") throw new Error("Expected a ready view");
  return view;
};

describe("calculableExercises", () => {
  it("lists the exercises with a standard and a counted load, grouped by muscle", () => {
    const groups = calculableExercises(data([]), "2026-03-05");
    expect(
      groups.map((g) => [g.muscle, g.exercises.map((e) => e.name)]),
    ).toEqual([
      ["Abs", ["Plank"]],
      ["Biceps", ["Barbell curl"]],
      ["Chest", ["Bench press", "Push-up"]],
    ]);
  });

  it("leaves out an exercise whose load is not comparable on that day", () => {
    const names = calculableExercises(data([]), "2025-12-15").flatMap((g) =>
      g.exercises.map((e) => e.name),
    );
    expect(names).not.toContain("Bench press");
    expect(names).toContain("Push-up");
  });
});

describe("loadHint", () => {
  it("names the equipment added on that day, and nothing once the rule ends", () => {
    expect(loadHint(data([]), "Barbell curl", "2026-02-01")).toEqual({
      kind: "add_empty_weight",
      equipment: "EZ bar",
      kg: 8,
    });
    expect(loadHint(data([]), "Barbell curl", "2026-04-02")).toEqual({
      kind: "as_entered",
    });
  });
});

describe("setCalculatorPath", () => {
  const exercise = (name: string) => {
    const found = reference.exercises.get(name);
    if (found === undefined) throw new Error(`Unknown exercise ${name}`);
    return found;
  };
  /** The query of the address, or `undefined` when there is none. */
  const query = (
    name: string,
    logged: WorkoutSet,
    today: string,
  ): Record<string, string> | undefined => {
    const path = setCalculatorPath(data([]), exercise(name), logged, today);
    return path === undefined
      ? undefined
      : Object.fromEntries(new URL(path, "http://x").searchParams);
  };

  it("fills the form the set belongs to, its load under today's rule", () => {
    // 30 kg logged on the EZ bar's 8 kg while plates alone were entered: 38 kg today.
    expect(
      query(
        "Barbell curl",
        set("2026-03-04", "Barbell curl", { load: 30, reps: 10, rir: 4 }),
        "2026-04-02",
      ),
    ).toEqual({
      exercise: "Barbell curl",
      mode: "sets",
      prev: formKey("Barbell curl", "sets"),
      load: "38",
      reps: "10",
      effort: "4",
      bodyweight: "70",
    });
  });

  it("fills the fields of each measure", () => {
    expect(
      query(
        "Push-up",
        set("2026-03-02", "Push-up", { reps: 15, rir: 3 }),
        "2026-03-05",
      ),
    ).toMatchObject({ added: "", reps: "15", effort: "3", bodyweight: "70" });
    expect(
      query(
        "Plank",
        set("2026-03-04", "Plank", { duration: 75 }),
        "2026-03-05",
      ),
    ).toMatchObject({ duration: "75", bodyweight: "70" });
  });

  it("keeps the profile's weight when none is known on the set's date", () => {
    const filled = query(
      "Push-up",
      set("2025-12-20", "Push-up", { reps: 15 }),
      "2026-03-05",
    );
    expect(filled).toMatchObject({ reps: "15", effort: "" });
    expect(filled).not.toHaveProperty("bodyweight");
  });

  it("gives no address for an exercise the calculator cannot rank today", () => {
    expect(
      query(
        "Bench press",
        set("2025-12-10", "Bench press", { load: 60, reps: 8 }),
        "2025-12-15",
      ),
    ).toBeUndefined();
  });
});

describe("parseInputs", () => {
  const fields = ["load", "reps", "effort", "bodyweight"] as const;

  it("reads a decimal comma and converts an RPE into RIR", () => {
    const parsed = parseInputs(
      values({ load: "82,5", reps: "5", effort: "8" }),
      fields,
      "rpe",
    );
    expect(parsed).toMatchObject({
      inputs: { load: 82.5, reps: 5, rir: 2, bodyweight: 70 },
    });
  });

  it("counts a blank added load as none", () => {
    const parsed = parseInputs(
      values({ reps: "12", effort: "2" }),
      ["added", "reps", "effort", "bodyweight"],
      "rir",
    );
    expect(parsed).toMatchObject({ inputs: { added: 0, reps: 12, rir: 2 } });
  });

  it("counts a blank effort as to failure", () => {
    const parsed = parseInputs(
      values({ load: "60", reps: "8" }),
      fields,
      "rir",
    );
    expect(parsed).toMatchObject({ inputs: { rir: 0 } });
  });

  it("reports every field out of its range", () => {
    const parsed = parseInputs(
      values({ load: "abc", reps: "2.5", effort: "10.5", bodyweight: "" }),
      fields,
      "rir",
    );
    expect("errors" in parsed && [...parsed.errors]).toEqual([
      ["load", { kind: "number" }],
      ["reps", { kind: "whole" }],
      ["effort", { kind: "range", min: 0, max: 10 }],
      ["bodyweight", { kind: "required" }],
    ]);
  });

  it("takes efforts by steps of 0.5", () => {
    const parsed = parseInputs(
      values({ load: "60", reps: "8", effort: "7.3" }),
      fields,
      "rpe",
    );
    expect("errors" in parsed && parsed.errors.get("effort")).toEqual({
      kind: "half",
    });
  });
});

describe("effortAboveCap", () => {
  it("flags a valid effort that ranks as the cap: RIR above 4, RPE below 6", () => {
    expect(
      ["4", "4.5", "10", "", "11", "abc"].map((v) => effortAboveCap(v, "rir")),
    ).toEqual([false, true, true, false, false, false]);
    expect(
      ["6", "5,5", "0", "", "-1"].map((v) => effortAboveCap(v, "rpe")),
    ).toEqual([false, true, true, false, false]);
  });
});

describe("buildCalculator", () => {
  it("opens a bodyweight exercise on its best set with its added load", () => {
    const d = data([
      set("2026-03-02", "Push-up", { load: 8, reps: 10, rir: 4 }),
    ]);
    const view = ready(
      buildCalculator(d, { exercise: "Push-up" }, "2026-03-05"),
    );
    const row = rankAt(d, "2026-03-02").rows.find(
      (r) => r.kind === "exercise" && r.exercise === "Push-up",
    );
    expect(view.fields).toEqual(["added", "reps", "effort", "bodyweight"]);
    expect(view.values.added).toBe("8");
    expect(view.best?.date).toBe("2026-03-02");
    expect(row?.kind === "exercise" && row.rank).toBe(view.result?.rank);
  });

  it("opens on the best ranked set, with the rank the ranking gives it", () => {
    const d = data(SETS);
    const snapshot = rankAt(d, "2026-03-04");
    for (const name of ["Bench press", "Push-up", "Plank"]) {
      const view = ready(buildCalculator(d, { exercise: name }, "2026-03-05"));
      const row = snapshot.rows.find(
        (r) => r.kind === "exercise" && r.exercise === name,
      );
      expect(row?.kind).toBe("exercise");
      if (row?.kind !== "exercise") continue;
      expect(view.result?.rank).toBe(row.rank);
      expect(view.result?.points).toBe(row.points);
      expect(view.result?.value).toBeCloseTo(row.value, 9);
      expect(view.best?.date).toBe(row.bestSetDate);
    }
  });

  it("skips warm-up sets and writes the effort in the chosen unit", () => {
    const view = ready(
      buildCalculator(
        data(SETS),
        { exercise: "Bench press", unit: "rpe" },
        "2026-03-05",
      ),
    );
    expect(view.values).toMatchObject({ load: "60", reps: "8", effort: "8" });
  });

  describe("a value out of its range", () => {
    const typed = {
      exercise: "Bench press",
      prev: formKey("Bench press", "sets"),
      prevUnit: "rir",
      unit: "rir",
      load: "1200",
      reps: "0",
      effort: "12",
      bodyweight: "70",
    };

    it("is set back to the nearest limit, with a note, once committed", () => {
      const view = ready(buildCalculator(data(SETS), typed, "2026-03-05"));
      expect(view.values).toMatchObject({
        load: "1000",
        reps: "1",
        effort: "10",
      });
      expect([...view.clamped]).toEqual([
        ["load", { to: 1000, bound: "max" }],
        ["reps", { to: 1, bound: "min" }],
        ["effort", { to: 10, bound: "max" }],
      ]);
      expect(view.errors.size).toBe(0);
      expect(view.result).toBeDefined();
    });

    it("keeps an effort above the cap, flagged, even while typing", () => {
      for (const live of [{}, { live: "1" }]) {
        const view = ready(
          buildCalculator(
            data(SETS),
            { ...typed, load: "60", reps: "8", effort: "7", ...live },
            "2026-03-05",
          ),
        );
        expect(view.values.effort).toBe("7");
        expect(view.effortCapped).toBe(true);
        expect(view.errors.size).toBe(0);
      }
    });

    it("stays as typed while typing, so the result dims", () => {
      const view = ready(
        buildCalculator(data(SETS), { ...typed, live: "1" }, "2026-03-05"),
      );
      expect(view.values).toMatchObject({
        load: "1200",
        reps: "0",
        effort: "12",
      });
      expect(view.clamped.size).toBe(0);
      expect(view.errors.get("load")).toEqual({
        kind: "range",
        min: 0,
        max: 1000,
      });
    });

    it("leaves the other errors as they were", () => {
      const view = ready(
        buildCalculator(
          data(SETS),
          { ...typed, load: "abc", reps: "2.5", effort: "" },
          "2026-03-05",
        ),
      );
      expect(view.clamped.size).toBe(0);
      expect([...view.errors]).toEqual([
        ["load", { kind: "number" }],
        ["reps", { kind: "whole" }],
      ]);
    });

    it("is set back before a change of mode converts it", () => {
      const view = ready(
        buildCalculator(
          data(SETS),
          { ...typed, load: "60", reps: "400", effort: "0", mode: "e1rm" },
          "2026-03-05",
        ),
      );
      // 60 × (1 + 300 / 30) = 660; the note stays with reps, now a hidden field.
      expect(view.values).toMatchObject({ reps: "300", e1rm: "660" });
      expect(view.clamped.size).toBe(0);
    });
  });

  it("opens without an error on a best set logged with a RIR above 4", () => {
    const view = ready(
      buildCalculator(
        data([set("2026-03-02", "Bench press", { load: 60, reps: 8, rir: 6 })]),
        { exercise: "Bench press" },
        "2026-03-05",
      ),
    );
    expect(view.values.effort).toBe("6");
    expect(view.errors.size).toBe(0);
    expect(view.result).toBeDefined();
    expect(view.best?.date).toBe("2026-03-02");
  });

  it("converts a load logged under another rule into today's load", () => {
    const d = data([
      set("2026-02-01", "Barbell curl", { load: 30, reps: 10, rir: 1 }),
    ]);
    const view = ready(
      buildCalculator(d, { exercise: "Barbell curl" }, "2026-04-10"),
    );
    // 30 kg plus the 8 kg EZ bar in February, typed as 38 kg once the bar is counted.
    expect(view.values.load).toBe("38");
    expect(view.best?.converted).toEqual({ logged: 30, today: 38 });
    const row = rankAt(d, "2026-02-01").rows.find((r) => r.kind === "exercise");
    expect(row?.kind === "exercise" && row.rank).toBe(view.result?.rank);
  });

  it("ranks the typed values once the form was shown for the same exercise", () => {
    const view = ready(
      buildCalculator(
        data(SETS),
        {
          exercise: "Bench press",
          prev: formKey("Bench press", "sets"),
          prevUnit: "rir",
          unit: "rir",
          load: "100",
          reps: "3",
          effort: "",
          bodyweight: "70",
        },
        "2026-03-05",
      ),
    );
    expect(view.values.load).toBe("100");
    expect(view.best).toBeUndefined();
    expect(view.result?.value).toBeCloseTo(110, 9);
  });

  it("converts the typed effort when the unit changes", () => {
    const view = ready(
      buildCalculator(
        data(SETS),
        {
          exercise: "Bench press",
          prev: formKey("Bench press", "sets"),
          prevUnit: "rir",
          unit: "rpe",
          load: "60",
          reps: "8",
          effort: "2",
          bodyweight: "70",
        },
        "2026-03-05",
      ),
    );
    expect(view.values.effort).toBe("8");
    expect(view.errors.size).toBe(0);
  });

  it("starts from the best set again when the exercise changes", () => {
    const view = ready(
      buildCalculator(
        data(SETS),
        {
          exercise: "Push-up",
          prev: formKey("Bench press", "sets"),
          reps: "99",
          bodyweight: "70",
        },
        "2026-03-05",
      ),
    );
    expect(view.values.reps).toBe("15");
  });

  it("leaves an exercise without a ranked set empty, with no error", () => {
    const view = ready(
      buildCalculator(data([]), { exercise: "Bench press" }, "2026-03-05"),
    );
    expect(view.values.load).toBe("");
    expect(view.errors.size).toBe(0);
    expect(view.result).toBeUndefined();
  });

  it("says when the body weight differs from the profile", () => {
    const view = ready(
      buildCalculator(
        data(SETS),
        { exercise: "Bench press", bodyweight: "80" },
        "2026-03-05",
      ),
    );
    expect(view.bodyweightChanged).toBe(true);
  });

  const typed = {
    exercise: "Bench press",
    prev: formKey("Bench press", "sets"),
    prevUnit: "rpe",
    unit: "rpe",
    load: "100",
    reps: "3",
    effort: "9",
    bodyweight: "80",
  };

  it("goes back to the best set, in RIR with the profile body weight, on restore", () => {
    const d = data(SETS);
    const opened = ready(
      buildCalculator(d, { exercise: "Bench press" }, "2026-03-05"),
    );
    const restored = ready(
      buildCalculator(d, { ...typed, restore: "1" }, "2026-03-05"),
    );
    expect(restored.unit).toBe("rir");
    expect(restored.values).toEqual(opened.values);
    expect(restored.result).toEqual(opened.result);
    expect(restored.best?.date).toBe("2026-03-02");
    expect(restored.bodyweightChanged).toBe(false);
  });

  it("keeps the mode on restore", () => {
    const d = data(SETS);
    const restored = ready(
      buildCalculator(
        d,
        {
          exercise: "Bench press",
          mode: "e1rm",
          prev: formKey("Bench press", "e1rm"),
          e1rm: "150",
          bodyweight: "70",
          restore: "1",
        },
        "2026-03-05",
      ),
    );
    const opened = ready(
      buildCalculator(
        d,
        { exercise: "Bench press", mode: "e1rm" },
        "2026-03-05",
      ),
    );
    expect(restored.mode).toBe("e1rm");
    expect(restored.values).toEqual(opened.values);
  });

  it("offers the restore only when the form differs from the best set in RIR", () => {
    const d = data(SETS);
    const at = (query: Record<string, string>) =>
      ready(buildCalculator(d, query, "2026-03-05")).restore;
    expect(at({ exercise: "Bench press" })).toBeUndefined();
    expect(at({ ...typed, restore: "1" })).toBeUndefined();
    expect(at(typed)).toEqual({ date: "2026-03-02" });
    expect(at({ exercise: "Bench press", unit: "rpe" })).toEqual({
      date: "2026-03-02",
    });
    expect(at({ exercise: "Bench press", bodyweight: "80" })).toEqual({
      date: "2026-03-02",
    });
    expect(
      ready(buildCalculator(data([]), typed, "2026-03-05")).restore,
    ).toBeUndefined();
  });
});

describe("buildCalculator, change of mode", () => {
  const d = data(SETS);
  const TODAY = "2026-03-05";
  type Ready = ReturnType<typeof ready>;

  /** The query the browser sends for the form of `view`, hidden fields included. */
  const resend = (view: Ready, changes: Record<string, string>) => {
    const query: Record<string, string> = {
      exercise: view.exercise.name,
      prev: formKey(view.exercise.name, view.mode),
      prevUnit: view.unit,
      unit: view.unit,
      mode: view.mode,
    };
    for (const field of [...view.fields, ...view.carried]) {
      query[field] = view.values[field];
    }
    for (const field of EXACT_FIELDS) {
      const n = view.exact[field];
      if (n !== undefined) query[EXACT_KEYS[field]] = String(n);
    }
    return ready(buildCalculator(d, { ...query, ...changes }, TODAY));
  };

  const typedSet = ready(
    buildCalculator(
      d,
      {
        exercise: "Bench press",
        prev: formKey("Bench press", "sets"),
        prevUnit: "rir",
        unit: "rir",
        load: "45",
        reps: "15",
        effort: "2.5",
        bodyweight: "70",
      },
      TODAY,
    ),
  );

  it("converts the typed set into its e1RM, unrounded", () => {
    const view = resend(typedSet, { mode: "e1rm" });
    // 45 × (1 + 17.5 / 30) = 71.25, which one decimal would round to 71.3.
    expect(view.values.e1rm).toBe("71.25");
    expect(view.result?.value).toBe(typedSet.result?.value);
    expect(view.result?.points).toBe(typedSet.result?.points);
    expect(view.carried).toEqual(["load", "reps", "effort"]);
  });

  it("gives back the typed set after a round trip", () => {
    const back = resend(resend(typedSet, { mode: "e1rm" }), { mode: "sets" });
    expect(back.values).toMatchObject({
      load: "45",
      reps: "15",
      effort: "2.5",
    });
    expect(back.result).toEqual(typedSet.result);
  });

  it("works out the load of a typed e1RM, keeping the reps and effort", () => {
    const e1rm = resend(resend(typedSet, { mode: "e1rm" }), { e1rm: "75" });
    const sets = resend(e1rm, { mode: "sets" });
    // 75 / (1 + 17.5 / 30) = 47.368421…
    expect(sets.values).toMatchObject({ load: "47.37", reps: "15" });
    expect(sets.exact.load).toBeCloseTo(47.368421, 6);
    expect(sets.result?.value).toBeCloseTo(75, 9);
    const again = resend(sets, { mode: "e1rm" });
    expect(again.values.e1rm).toBe("75");
    expect(again.result?.value).toBe(75);
  });

  it("uses the typed value once a rounded field is edited", () => {
    const e1rm = resend(resend(typedSet, { mode: "e1rm" }), { e1rm: "75" });
    const sets = resend(e1rm, { mode: "sets" });
    const edited = resend(sets, { load: "47.4" });
    expect(edited.exact.load).toBeUndefined();
    expect(edited.result?.value).toBeCloseTo(47.4 * (1 + 17.5 / 30), 9);
  });

  it("opens the e1RM of the best set unrounded, with the rank of the set", () => {
    const best = data([
      set("2026-03-02", "Bench press", { load: 61, reps: 7, rir: 1 }),
    ]);
    const open = (mode: string) =>
      ready(buildCalculator(best, { exercise: "Bench press", mode }, TODAY));
    const e1rm = open("e1rm");
    // 61 × (1 + 8 / 30) = 77.2666…
    expect(e1rm.values.e1rm).toBe("77.27");
    expect(e1rm.result?.value).toBe(open("sets").result?.value);
    expect(e1rm.best?.date).toBe("2026-03-02");
  });

  it("keeps the effort unit through the e1RM mode", () => {
    const rpe = resend(typedSet, { unit: "rpe" });
    const back = resend(resend(rpe, { mode: "e1rm" }), { mode: "sets" });
    expect(back.unit).toBe("rpe");
    expect(back.values.effort).toBe("7.5");
  });

  it("leaves the e1RM empty when the typed set cannot be read", () => {
    const view = resend(typedSet, { mode: "e1rm", reps: "" });
    expect(view.values.e1rm).toBe("");
    expect(view.errors.get("e1rm")).toEqual({ kind: "required" });
  });

  it("takes the reps and effort of the best set when none were typed", () => {
    const e1rm = resend(resend(typedSet, { mode: "e1rm" }), {
      e1rm: "80",
      reps: "",
    });
    const sets = resend(e1rm, { mode: "sets" });
    // The best set is 60 × 8 at RIR 2: 80 / (1 + 10 / 30) = 60.
    expect(sets.values).toMatchObject({ load: "60", reps: "8", effort: "2" });
  });

  it("reports a load worked out below zero as out of range", () => {
    const curl = ready(
      buildCalculator(
        d,
        {
          exercise: "Barbell curl",
          mode: "e1rm",
          prev: formKey("Barbell curl", "e1rm"),
          e1rm: "4",
          load: "20",
          reps: "10",
          effort: "0",
          unit: "rir",
          bodyweight: "70",
        },
        TODAY,
      ),
    );
    const sets = resend(curl, { mode: "sets" });
    // 4 / (1 + 10 / 30) = 3 kg in all, less the 8 kg EZ bar.
    expect(sets.values.load).toBe("-5");
    expect(sets.errors.get("load")).toEqual({
      kind: "range",
      min: 0,
      max: 1000,
    });
  });
});

describe("buildCalculator, a row of the tiers", () => {
  const d = data(SETS);
  const TODAY = "2026-03-05";
  const shown = (query: Record<string, string>) =>
    ready(buildCalculator(d, query, TODAY));
  // The row above the rank reached, which the typed values do not reach yet.
  const pressNext = (query: Record<string, string>) => {
    const before = shown(query);
    const index = (before.result?.current ?? 0) + 1;
    const row = before.result?.tiers[index];
    if (row?.min === undefined) throw new Error("Expected a reachable row");
    return { before, row, after: shown({ ...query, tier: String(index) }) };
  };

  it("puts its load in « Charge », keeping the reps and effort", () => {
    const { row, after } = pressNext({
      exercise: "Bench press",
      prev: formKey("Bench press", "sets"),
      prevUnit: "rir",
      unit: "rir",
      load: "45",
      reps: "15",
      effort: "2.5",
      bodyweight: "70",
    });
    expect(after.values).toMatchObject({
      load: String(row.min),
      reps: "15",
      effort: "2.5",
    });
    expect(after.result?.rank).toBe(row.rank);
  });

  it("puts its e1RM in the e1RM field", () => {
    const { row, after } = pressNext({
      exercise: "Bench press",
      mode: "e1rm",
      prev: formKey("Bench press", "e1rm"),
      e1rm: "75",
      bodyweight: "70",
    });
    expect(after.values.e1rm).toBe(String(row.min));
    expect(after.result?.rank).toBe(row.rank);
  });

  it("puts its reps in « Répétitions » for a bodyweight exercise", () => {
    const { row, after } = pressNext({
      exercise: "Push-up",
      prev: formKey("Push-up", "sets"),
      prevUnit: "rir",
      unit: "rir",
      added: "",
      reps: "15",
      effort: "3",
      bodyweight: "70",
    });
    expect(after.values).toMatchObject({ reps: String(row.min), effort: "3" });
    expect(after.result?.rank).toBe(row.rank);
  });

  it("puts its duration in the duration field", () => {
    const { row, after } = pressNext({
      exercise: "Plank",
      prev: formKey("Plank", "sets"),
      duration: "75",
      bodyweight: "70",
    });
    expect(after.values.duration).toBe(String(row.min));
    expect(after.result?.rank).toBe(row.rank);
  });

  it("changes nothing for a row out of reach, a wrong index or a new exercise", () => {
    const query = {
      exercise: "Bench press",
      prev: formKey("Bench press", "sets"),
      prevUnit: "rir",
      unit: "rir",
      load: "45",
      reps: "15",
      effort: "2.5",
      bodyweight: "70",
    };
    const before = shown(query);
    const unreachable = before.result?.tiers.findIndex(
      (t) => t.min === undefined,
    );
    for (const tier of [String(unreachable), "999", "-1", "x", ""]) {
      expect(shown({ ...query, tier }).values).toEqual(before.values);
    }
    // A change of exercise starts from the best set, whatever the row.
    expect(
      shown({ ...query, exercise: "Barbell curl", tier: "3" }).values,
    ).toEqual(shown({ exercise: "Barbell curl" }).values);
  });
});

describe("calculate", () => {
  const bench = reference.exercises.get("Bench press");
  const inputs: Inputs = {
    load: 60,
    added: 0,
    reps: 8,
    rir: 2,
    e1rm: 0,
    duration: 0,
    bodyweight: 70,
  };

  it("gives each tier the smallest load, by steps of 0.5 kg, that reaches it", () => {
    if (bench === undefined) throw new Error("Missing exercise");
    const d = data([]);
    const result = calculate(d, bench, "sets", inputs, "2026-03-05");
    expect(result?.tiers[0]?.min).toBe(0);
    const ranks = result?.tiers ?? [];
    expect(ranks.length).toBeGreaterThan(1);
    for (const [i, tier] of ranks.entries()) {
      if (i === 0 || tier.min === undefined) continue;
      const at = calculate(
        d,
        bench,
        "sets",
        { ...inputs, load: tier.min },
        "2026-03-05",
      );
      const below = calculate(
        d,
        bench,
        "sets",
        { ...inputs, load: tier.min - 0.5 },
        "2026-03-05",
      );
      expect(at?.current).toBeGreaterThanOrEqual(i);
      expect(below?.current).toBeLessThan(i);
    }
  });

  it("ranks a bodyweight set with added load, its tiers in repetitions", () => {
    const pushUp = reference.exercises.get("Push-up");
    if (pushUp === undefined) throw new Error("Missing exercise");
    const d = data([]);
    const loaded = { ...inputs, added: 8, reps: 10, rir: 4, bodyweight: 68 };
    const result = calculate(d, pushUp, "sets", loaded, "2026-03-05");
    // (68 + 8) × (1 + 14 / 30) read back at 68 kg: 19.18 repetitions.
    expect(result?.value).toBeCloseTo(19.18, 2);
    for (const [i, tier] of (result?.tiers ?? []).entries()) {
      if (i === 0 || tier.min === undefined) continue;
      expect(Number.isInteger(tier.min)).toBe(true);
      const at = (reps: number) =>
        calculate(d, pushUp, "sets", { ...loaded, reps }, "2026-03-05");
      expect(at(tier.min)?.current).toBeGreaterThanOrEqual(i);
      if (tier.min > 1) expect(at(tier.min - 1)?.current).toBeLessThan(i);
    }
  });

  it("names the next rank and the load still missing", () => {
    if (bench === undefined) throw new Error("Missing exercise");
    const result = calculate(data([]), bench, "sets", inputs, "2026-03-05");
    const next = result?.tiers[result.current + 1];
    expect(result?.next).toEqual({
      rank: next?.rank,
      min: next?.min,
      missing: (next?.min ?? 0) - 60,
    });
  });
});

describe("quantityChart", () => {
  const inputs: Inputs = {
    load: 60,
    added: 0,
    reps: 8,
    rir: 2,
    e1rm: 0,
    duration: 0,
    bodyweight: 70,
  };
  const chartOf = (name: string, typed: Inputs) => {
    const exercise = reference.exercises.get(name);
    if (exercise === undefined) throw new Error("Missing exercise");
    const d = data([]);
    const result = calculate(d, exercise, "sets", typed, "2026-03-05");
    if (result === undefined) throw new Error("Expected a result");
    const chart = quantityChart(
      d,
      exercise,
      "sets",
      typed,
      "2026-03-05",
      result,
      reference.emblems,
    );
    if (chart === undefined) throw new Error("Expected a chart");
    return { result, chart };
  };

  it("states each rank in the load of the tiers and marks the typed load", () => {
    const { result, chart } = chartOf("Bench press", inputs);
    expect(chart.ranks.map((r) => r.shown)).toEqual(
      result.tiers.map((t) => t.min ?? null),
    );
    expect(chart.current).toMatchObject({
      value: 60,
      rank: result.rank,
      points: result.points,
      index: result.current,
    });
    const next = result.tiers[result.current + 1];
    expect(chart.next).toEqual({ rank: next?.rank, value: next?.min });
    expect(chart.ranks[result.current + 1]?.toGo).toBe((next?.min ?? 0) - 60);
    expect(chart.ranks[result.current]?.toGo).toBeNull();
  });

  it("draws a rising curve that meets each tier at the start of its rank", () => {
    // Added load turns repetitions into a curve rather than a straight line.
    const loaded = { ...inputs, added: 8, reps: 10, rir: 4, bodyweight: 68 };
    const { result, chart } = chartOf("Push-up", loaded);
    for (const [i, p] of chart.points.entries()) {
      const before = chart.points[i - 1];
      if (before === undefined) continue;
      expect(p.x).toBeGreaterThan(before.x);
      expect(p.value).toBeGreaterThanOrEqual(before.value);
    }
    // A tier is the first whole repetition at or above the start.
    for (const [i, tier] of result.tiers.entries()) {
      const start = chart.points.find((p) => p.x === i);
      if (i === 0 || tier.min === undefined || start === undefined) continue;
      expect(start.value).toBeLessThanOrEqual(tier.min);
      if (tier.min > 1) expect(start.value).toBeGreaterThan(tier.min - 1);
    }
  });
});
