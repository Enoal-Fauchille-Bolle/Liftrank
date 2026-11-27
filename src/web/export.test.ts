import { describe, expect, it } from "vitest";
import type { Exercise, RankingData, WorkoutSet } from "../ranking/index.ts";
import type { MarkedSet } from "../db/ranking-data.ts";
import { dayOf } from "./history.ts";
import {
  buildExport,
  exerciseGroups,
  parseExportChoices,
  periodRange,
  shiftMonths,
  type ExportChoices,
} from "./export.ts";

const exercise = (
  name: string,
  muscle: string,
  measure: Exercise["measure"],
): [string, Exercise] => [
  name,
  { name, muscle, standard: "", measure, mapping: "exact" },
];

const set = (
  date: string,
  name: string,
  overrides: Partial<WorkoutSet> = {},
): WorkoutSet => ({
  date,
  exercise: name,
  load: null,
  reps: null,
  rir: null,
  duration: null,
  warmup: false,
  ...overrides,
});

let nextId = 1;
/** A stored set; `out` marks it taken out of the ranking by hand. */
const stored = (s: WorkoutSet, time = "10:00", out = false): MarkedSet => ({
  id: nextId++,
  startedAt: `${s.date} ${time}`,
  own: out ? false : null,
  set: s,
  mark: out ? { counted: false, source: { by: "set" } } : undefined,
});

// Invented values: nothing here needs a standard, a scale or anchors.
const data = (sets: readonly WorkoutSet[]): RankingData => ({
  exercises: new Map([
    exercise("Curl", "Bras", "1rm"),
    exercise("Curl marteau", "Bras", "1rm"),
    exercise("Gainage", "Abdominaux", "time"),
    exercise("Pompes", "Pectoraux", "reps"),
    exercise("Course", "Cardio", null),
  ]),
  loadRules: [],
  emptyWeights: new Map(),
  standards: new Map(),
  percentileAnchors: [],
  scale: { basis: "percentile", ceiling: null, ranks: [] },
  bodyweights: [
    { date: "2000-01-01", bodyweight: 70 },
    { date: "2026-10-01", bodyweight: 72 },
    { date: "2026-11-20", bodyweight: 73.5 },
  ],
  sets,
});

const query =
  (entries: Record<string, string | readonly string[]>) => (name: string) => {
    const value = entries[name];
    return value === undefined
      ? []
      : typeof value === "string"
        ? [value]
        : value;
  };

const choices = (overrides: Partial<ExportChoices> = {}): ExportChoices => ({
  parts: new Set(["bests", "evolution", "sessions", "records"]),
  charts: true,
  tables: true,
  period: "all",
  from: undefined,
  to: undefined,
  name: "",
  removed: false,
  exercises: { kind: "all" },
  ...overrides,
});

describe("parseExportChoices", () => {
  it("keeps the known parts and reads the boxes", () => {
    const parsed = parseExportChoices(
      query({
        part: ["records", "rank", "bodyweight"],
        charts: "1",
        period: "3m",
        removed: "1",
      }),
    );
    expect([...parsed.parts]).toEqual(["records", "bodyweight"]);
    expect(parsed).toMatchObject({
      charts: true,
      tables: false,
      period: "3m",
      removed: true,
      exercises: { kind: "all" },
    });
  });

  it("falls back to the whole history and drops dates that are not dates", () => {
    const parsed = parseExportChoices(
      query({ period: "2w", from: "2026-13-01", to: "hier" }),
    );
    expect(parsed).toMatchObject({
      period: "all",
      from: undefined,
      to: undefined,
    });
  });

  it("trims the name and caps its length", () => {
    expect(parseExportChoices(query({ name: "  Alex  " })).name).toBe("Alex");
    expect(
      parseExportChoices(query({ name: "a".repeat(200) })).name,
    ).toHaveLength(80);
  });

  it("reads exercises kept or skipped, kept first", () => {
    expect(
      parseExportChoices(query({ ex: ["Curl"], skip: ["Gainage"] })).exercises,
    ).toEqual({ kind: "only", names: new Set(["Curl"]) });
    expect(parseExportChoices(query({ skip: ["Gainage"] })).exercises).toEqual({
      kind: "skip",
      names: new Set(["Gainage"]),
    });
  });
});

describe("shiftMonths", () => {
  it("moves by whole months, on the last day of a shorter month", () => {
    expect(shiftMonths("2026-01-15", -3)).toBe("2025-10-15");
    expect(shiftMonths("2026-03-31", -1)).toBe("2026-02-28");
    expect(shiftMonths("2024-02-29", -12)).toBe("2023-02-28");
  });
});

describe("periodRange", () => {
  const today = "2026-11-27";
  it("ends a ready-made period today", () => {
    expect(periodRange(choices({ period: "1m" }), today)).toEqual({
      from: "2026-10-27",
      to: today,
    });
    expect(periodRange(choices({ period: "1y" }), today)).toEqual({
      from: "2025-11-27",
      to: today,
    });
  });

  it("leaves the whole history open on both sides", () => {
    expect(periodRange(choices(), today)).toEqual({
      from: undefined,
      to: undefined,
    });
  });

  it("uses the typed dates, swapped when in the wrong order", () => {
    const custom = (from?: string, to?: string) =>
      periodRange(choices({ period: "custom", from, to }), today);
    expect(custom("2026-11-01", "2026-10-01")).toEqual({
      from: "2026-10-01",
      to: "2026-11-01",
    });
    expect(custom("2026-10-01")).toEqual({ from: "2026-10-01", to: undefined });
  });
});

describe("exerciseGroups", () => {
  it("lists exercises with a working set under their muscle, unknown ones last", () => {
    const sets = [
      set("2026-11-01", "Pompes", { reps: 20 }),
      set("2026-11-01", "Curl", { load: 20, reps: 10 }),
      set("2026-11-01", "Squat sauté", { reps: 10 }),
      set("2026-11-01", "Gainage", { duration: 60, warmup: true }),
    ];
    expect(
      exerciseGroups(
        data(sets),
        sets.map((s) => stored(s)),
      ),
    ).toEqual([
      { muscle: "Bras", items: [{ exercise: "Curl" }] },
      { muscle: "Pectoraux", items: [{ exercise: "Pompes" }] },
      { muscle: "", items: [{ exercise: "Squat sauté" }] },
    ]);
  });
});

describe("buildExport", () => {
  const today = "2026-11-27";
  // One repetition counts as an estimated maximum a little above the load (Epley).
  const oneRep = (load: number) => load * (1 + 1 / 30);
  const kg = (load: number) => expect.closeTo(oneRep(load), 9) as number;
  const sets = [
    set("2026-09-01", "Curl", { load: 40, reps: 1 }),
    set("2026-11-01", "Curl", { load: 30, reps: 1 }),
    set("2026-11-08", "Curl", { load: 35, reps: 1 }),
    set("2026-11-15", "Curl", { load: 35, reps: 1 }),
    set("2026-11-15", "Curl marteau", { load: 20, reps: 1 }),
    set("2026-11-15", "Pompes", { reps: 20 }),
    set("2026-11-15", "Gainage", { duration: 90 }),
    set("2026-11-15", "Course", { duration: 1200 }),
  ];
  const build = (over: Partial<ExportChoices>, all = sets) =>
    buildExport({
      choices: choices(over),
      data: data(all),
      sets: all.map((s) => stored(s)),
      today,
    });

  it("leaves out the parts not ticked", () => {
    const doc = build({ parts: new Set(["records"]) });
    expect(doc.records).toBeDefined();
    expect(doc.bests).toBeUndefined();
    expect(doc.evolution).toBeUndefined();
    expect(doc.sessions).toBeUndefined();
    expect(doc.bodyweights).toBeUndefined();
  });

  it("gives the best of the period and the first date it was done, by muscle", () => {
    const doc = build({ period: "1m" });
    expect(doc.bests).toEqual([
      {
        muscle: "Abdominaux",
        items: [
          {
            exercise: "Gainage",
            measure: "time",
            value: 90,
            date: "2026-11-15",
          },
        ],
      },
      {
        muscle: "Bras",
        items: [
          // 40 kg on 1 September is before the period.
          {
            exercise: "Curl",
            measure: "1rm",
            value: kg(35),
            date: "2026-11-08",
          },
          {
            exercise: "Curl marteau",
            measure: "1rm",
            value: kg(20),
            date: "2026-11-15",
          },
        ],
      },
      {
        muscle: "Pectoraux",
        items: [
          {
            exercise: "Pompes",
            measure: "reps",
            value: 20,
            date: "2026-11-15",
          },
        ],
      },
    ]);
  });

  it("gives each session's best, oldest first, and none without charts or tables", () => {
    const doc = build({
      period: "1m",
      exercises: { kind: "only", names: new Set(["Curl"]) },
    });
    expect(doc.evolution).toEqual([
      {
        muscle: "Bras",
        items: [
          {
            exercise: "Curl",
            measure: "1rm",
            points: [
              { date: "2026-11-01", day: dayOf("2026-11-01"), value: kg(30) },
              { date: "2026-11-08", day: dayOf("2026-11-08"), value: kg(35) },
              { date: "2026-11-15", day: dayOf("2026-11-15"), value: kg(35) },
            ],
          },
        ],
      },
    ]);
    expect(build({ charts: false, tables: false }).evolution).toBeUndefined();
  });

  it("keeps the records of the period, beaten against every earlier session", () => {
    // 35 kg on 8 November beats 30 kg but not 40 kg in September: no record.
    expect(build({ period: "1m" }).records).toEqual([]);
    expect(
      build({ period: "custom", from: "2026-11-01" }, [
        set("2026-09-01", "Curl", { load: 30, reps: 1 }),
        set("2026-11-08", "Curl", { load: 35, reps: 1 }),
      ]).records,
    ).toEqual([
      {
        date: "2026-11-08",
        records: [
          expect.objectContaining({
            exercise: "Curl",
            value: kg(35),
            previous: kg(30),
            previousDate: "2026-09-01",
          }),
        ],
      },
    ]);
  });

  it("lists the days newest first, workouts by time, sets as recorded", () => {
    const day = [
      stored(set("2026-11-15", "Curl", { load: 30, reps: 8 }), "18:30"),
      stored(set("2026-11-15", "Pompes", { reps: 20 }), "10:12"),
      stored(set("2026-11-15", "Pompes", { reps: 5, warmup: true }), "10:12"),
      stored(set("2026-11-15", "Pompes", { reps: 18 }), "10:12"),
      stored(set("2026-11-01", "Gainage", { duration: 60 }), "00:00"),
    ];
    const doc = buildExport({
      choices: choices(),
      data: data(day.map((s) => s.set)),
      sets: day,
      today,
    });
    expect(doc.sessions).toEqual([
      {
        date: "2026-11-15",
        workouts: [
          {
            time: "10:12",
            exercises: [
              {
                exercise: "Pompes",
                sets: [
                  expect.objectContaining({ reps: 20 }),
                  expect.objectContaining({ reps: 18 }),
                ],
              },
            ],
          },
          {
            time: "18:30",
            exercises: [
              {
                exercise: "Curl",
                sets: [expect.objectContaining({ load: 30 })],
              },
            ],
          },
        ],
      },
      {
        date: "2026-11-01",
        workouts: [
          {
            time: undefined,
            exercises: [
              {
                exercise: "Gainage",
                sets: [expect.objectContaining({ duration: 60 })],
              },
            ],
          },
        ],
      },
    ]);
  });

  it("lists the sets taken out of the ranking only when asked, in « Séances » only", () => {
    const kept = set("2026-11-15", "Curl", { load: 30, reps: 1 });
    const out = set("2026-11-15", "Curl", { load: 50, reps: 1 });
    const all = [stored(kept), stored(out, "10:00", true)];
    const counted = data([kept]);
    const doc = (removed: boolean) =>
      buildExport({
        choices: choices({ removed }),
        data: counted,
        sets: all,
        today,
      });
    expect(
      doc(false).sessions?.[0]?.workouts[0]?.exercises[0]?.sets,
    ).toHaveLength(1);
    expect(
      doc(true).sessions?.[0]?.workouts[0]?.exercises[0]?.sets,
    ).toHaveLength(2);
    // The best stays the one the app shows.
    expect(doc(true).bests?.[0]?.items[0]?.value).toBeCloseTo(oneRep(30));
  });

  it("leaves out the exercises skipped from every part", () => {
    const doc = build({
      exercises: { kind: "skip", names: new Set(["Curl"]) },
    });
    const names = (
      groups: readonly { items: readonly { exercise: string }[] }[],
    ) => groups.flatMap((g) => g.items.map((i) => i.exercise));
    expect(names(doc.bests ?? [])).not.toContain("Curl");
    expect(names(doc.evolution ?? [])).not.toContain("Curl");
    expect(
      doc.sessions?.flatMap((d) =>
        d.workouts.flatMap((w) => w.exercises.map((e) => e.exercise)),
      ),
    ).not.toContain("Curl");
  });

  it("gives the body weights of the period, newest first, only when ticked", () => {
    expect(build({ period: "3m" }).bodyweights).toBeUndefined();
    expect(
      build({ period: "3m", parts: new Set(["bodyweight"]) }).bodyweights,
    ).toEqual([
      { date: "2026-11-20", bodyweight: 73.5 },
      { date: "2026-10-01", bodyweight: 72 },
    ]);
  });
});
