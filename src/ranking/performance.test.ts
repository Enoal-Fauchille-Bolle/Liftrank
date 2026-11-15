import { describe, expect, test } from "vitest";
import {
  comparableLoad,
  estimateOneRepMax,
  performance,
} from "./performance.ts";
import type { Exercise, LoadRule, WorkoutSet } from "./types.ts";

const set = (overrides: Partial<WorkoutSet> = {}): WorkoutSet => ({
  date: "2026-03-10",
  exercise: "Curl",
  load: 30,
  reps: 10,
  rir: null,
  duration: null,
  warmup: false,
  ...overrides,
});

const exercise = (measure: Exercise["measure"]): Exercise => ({
  name: "Curl",
  muscle: "Arms",
  standard: "curl",
  measure,
  mapping: "exact",
});

const rules: LoadRule[] = [
  {
    exercise: "Curl",
    from: "2026-01-01",
    until: "2026-01-31",
    entry: { kind: "add_empty_weight", equipment: "Bar" },
  },
  {
    exercise: "Curl",
    from: "2026-02-01",
    until: "2026-02-28",
    entry: { kind: "add_empty_weight", equipment: "Old bar" },
  },
  {
    exercise: "Curl",
    from: "2026-04-01",
    until: null,
    entry: { kind: "not_comparable", comment: "new machine" },
  },
  {
    exercise: "Curl",
    from: "2026-01-01",
    until: null,
    entry: { kind: "as_entered" },
  },
];
const weights = new Map([["Bar", 12]]);

describe("estimateOneRepMax", () => {
  test("Epley with RIR added to the repetitions", () => {
    expect(estimateOneRepMax(60, 10, null)).toBe(80);
    expect(estimateOneRepMax(60, 8, 2)).toBe(80);
  });

  test("a RIR above 4 counts as 4", () => {
    expect(estimateOneRepMax(60, 6, 4)).toBe(80);
    expect(estimateOneRepMax(60, 6, 7)).toBe(80);
    expect(estimateOneRepMax(60, 6, 4.5)).toBe(80);
  });
});

describe("comparableLoad", () => {
  test("adds the empty weight while the rule is in force, last day included", () => {
    expect(comparableLoad(set({ date: "2026-01-31" }), rules, weights)).toEqual(
      { value: 42 },
    );
  });

  test("an unknown empty weight leaves the set unusable", () => {
    expect(comparableLoad(set({ date: "2026-02-10" }), rules, weights)).toEqual(
      {
        reason: { code: "unknown_empty_weight", equipment: "Old bar" },
      },
    );
  });

  test("the first matching rule wins", () => {
    expect(comparableLoad(set({ date: "2026-03-10" }), rules, weights)).toEqual(
      { value: 30 },
    );
    expect(comparableLoad(set({ date: "2026-04-02" }), rules, weights)).toEqual(
      {
        reason: { code: "load_not_comparable", comment: "new machine" },
      },
    );
  });

  test("a missing load is unusable unless an empty weight is added", () => {
    expect(comparableLoad(set({ load: null }), [], weights)).toEqual({
      reason: { code: "load_missing" },
    });
    expect(
      comparableLoad(set({ load: null, date: "2026-01-05" }), rules, weights),
    ).toEqual({
      value: 12,
    });
  });
});

describe("performance", () => {
  const base = {
    loadRules: [],
    emptyWeights: new Map<string, number>(),
    bodyweights: [{ date: "2000-01-01", bodyweight: 70 }],
  };

  test("1rm uses the comparable load", () => {
    expect(performance(set(), exercise("1rm"), base)).toEqual({ value: 40 });
  });

  test("time needs a duration, reps need repetitions", () => {
    expect(performance(set({ duration: 45 }), exercise("time"), base)).toEqual({
      value: 45,
    });
    expect(performance(set({ duration: 0 }), exercise("time"), base)).toEqual({
      reason: { code: "duration_missing" },
    });
    expect(performance(set({ reps: 0 }), exercise("1rm"), base)).toEqual({
      reason: { code: "reps_missing" },
    });
  });

  test("reps without added load is repetitions plus RIR", () => {
    expect(
      performance(
        set({ load: null, reps: 12, rir: 3 }),
        exercise("reps"),
        base,
      ),
    ).toEqual({
      value: 15,
    });
    expect(
      performance(
        set({ load: null, reps: 12, rir: 7 }),
        exercise("reps"),
        base,
      ),
    ).toEqual({
      value: 16,
    });
  });

  test("reps with added load needs a conversion", () => {
    const loaded = set({ load: 4, reps: 12, rir: 3 });
    expect(performance(loaded, exercise("reps"), base)).toEqual({
      reason: { code: "added_load_unsupported" },
    });
    const calls: unknown[] = [];
    const convertAddedLoad = (input: {
      bodyweight: number;
      addedLoad: number;
      estimatedMax: number;
    }) => {
      calls.push(input);
      return 99;
    };
    expect(
      performance(loaded, exercise("reps"), { ...base, convertAddedLoad }),
    ).toEqual({ value: 99 });
    expect(calls).toEqual([{ bodyweight: 70, addedLoad: 4, estimatedMax: 15 }]);
    performance(set({ load: 4, reps: 12, rir: 6 }), exercise("reps"), {
      ...base,
      convertAddedLoad,
    });
    expect(calls[1]).toEqual({
      bodyweight: 70,
      addedLoad: 4,
      estimatedMax: 16,
    });
  });

  test("reps use the body weight of the set's day", () => {
    const calls: number[] = [];
    const dated = {
      ...base,
      bodyweights: [
        { date: "2026-01-01", bodyweight: 68 },
        { date: "2026-01-10", bodyweight: 72 },
      ],
      convertAddedLoad: (input: { bodyweight: number }) => {
        calls.push(input.bodyweight);
        return 1;
      },
    };
    for (const date of [
      "2026-01-01",
      "2026-01-09",
      "2026-01-10",
      "2026-02-01",
    ]) {
      performance(set({ date, load: 4, reps: 10 }), exercise("reps"), dated);
    }
    expect(calls).toEqual([68, 68, 72, 72]);
  });

  test("reps before the first body weight stay unranked", () => {
    const late = {
      ...base,
      bodyweights: [{ date: "2026-01-10", bodyweight: 70 }],
    };
    const early = set({ date: "2026-01-09", load: null, reps: 12 });
    expect(performance(early, exercise("reps"), late)).toEqual({
      reason: { code: "bodyweight_unknown_on_set_date" },
    });
    expect(
      performance(set({ date: "2026-01-09" }), exercise("1rm"), late),
    ).toEqual({ value: 40 });
    expect(
      performance(
        set({ date: "2026-01-09", duration: 30 }),
        exercise("time"),
        late,
      ),
    ).toEqual({ value: 30 });
  });
});
