import { describe, expect, it } from "vitest";
import { dayOf, type CurvePoint } from "./history.ts";
import {
  chooseMonth,
  dayKeep,
  monthGrid,
  muscleAnchor,
  sessionDays,
  sessionDetail,
  shiftMonth,
} from "./sessions.ts";

const LADDER = ["Bronze 1", "Bronze 2", "Silver 1"];
const point = (date: string, rank: string, points: number): CurvePoint => ({
  date,
  day: dayOf(date),
  rank,
  points,
  height: LADDER.indexOf(rank) + points / 100,
});

describe("sessionDays", () => {
  const starts = new Map([
    ["2026-11-03", ["2026-11-03T00:00"]],
    ["2026-11-10", ["2026-11-10T11:57"]],
    ["2026-11-17", ["2026-11-17T10:12", "2026-11-17T18:30"]],
    ["2026-11-20", ["2026-11-20T09:00"]],
  ]);
  const sessions = new Map([
    ["2026-11-03", [{ exercise: "Curl", muscle: "Biceps", sets: 3 }]],
    [
      "2026-11-10",
      [
        { exercise: "Squat", muscle: "Jambes", sets: 4 },
        { exercise: "Rowing", muscle: "Dos", sets: 3 },
        { exercise: "Écarté", muscle: "Épaules", sets: 2 },
        { exercise: "Tirage", muscle: "Dos", sets: 3 },
        { exercise: "Inconnu", muscle: "", sets: 1 },
      ],
    ],
    ["2026-11-17", [{ exercise: "Squat", muscle: "Jambes", sets: 5 }]],
  ]);
  const overall = [
    point("2026-11-03", "Bronze 1", 80),
    point("2026-11-10", "Bronze 2", 10),
    point("2026-11-17", "Bronze 2", 4),
  ];
  const records = [
    { date: "2026-11-10", records: [] },
    {
      date: "2026-11-17",
      records: [
        {
          exercise: "Squat",
          muscle: "Jambes",
          measure: "1rm" as const,
          value: 100,
          previous: 90,
          previousDate: "2026-11-10",
        },
      ],
    },
  ];
  // 20 November has no counted set, as when taken out of the ranking.
  const counted = ["2026-11-03", "2026-11-10", "2026-11-17"].map((date) => ({
    date,
  }));
  const days = sessionDays(starts, sessions, overall, LADDER, records, {
    sets: counted,
    today: "2026-11-24",
  });

  it("lists the days newest first", () => {
    expect(days.map((d) => d.date)).toEqual([
      "2026-11-20",
      "2026-11-17",
      "2026-11-10",
      "2026-11-03",
    ]);
  });

  it("counts points across ranks and says when the rank itself moved", () => {
    const [, later, rankUp, first] = days;
    expect(first?.overall).toEqual({
      rank: "Bronze 1",
      points: 80,
      change: undefined,
      move: "same",
    });
    expect(rankUp?.overall).toEqual({
      rank: "Bronze 2",
      points: 10,
      change: 30,
      move: "up",
    });
    expect(later?.overall?.change).toBe(-6);
    expect(later?.overall?.move).toBe("same");
  });

  it("leaves the rank out of a day the overall curve skips", () => {
    expect(days[0]?.overall).toBeUndefined();
    expect(days[0]?.exercises).toBe(0);
  });

  it("gives the muscles once each in French order, and the counts", () => {
    const day = days[2];
    expect(day?.muscles).toEqual(["Dos", "Épaules", "Jambes"]);
    expect(day?.exercises).toBe(5);
    expect(day?.sets).toBe(13);
    expect(day?.records).toBe(0);
    expect(days[1]?.records).toBe(1);
  });

  it("keeps each workout and drops the midnight of a file without times", () => {
    expect(days[1]?.workouts).toBe(2);
    expect(days[1]?.times).toEqual(["10:12", "18:30"]);
    expect(days[3]?.workouts).toBe(1);
    expect(days[3]?.times).toEqual([]);
  });

  it("says until when each counted day keeps counting", () => {
    expect(days.map((d) => d.keep)).toEqual([
      undefined,
      { state: "until", deadline: "2026-12-15" },
      { state: "until", deadline: "2026-12-08" },
      { state: "until", deadline: "2026-12-01" },
    ]);
  });
});

describe("dayKeep", () => {
  const counted = new Set(["2026-10-01", "2026-10-02", "2026-10-29"]);

  it("drops a day once a session is logged 28 days after it, not 27", () => {
    expect(dayKeep("2026-10-01", counted, "2026-10-29", "2026-11-24")).toEqual({
      state: "out",
    });
    expect(dayKeep("2026-10-02", counted, "2026-10-29", "2026-11-24")).toEqual({
      state: "next",
    });
  });

  it("keeps a day while no session is logged, even past its deadline", () => {
    const alone = new Set(["2026-10-01"]);
    expect(dayKeep("2026-10-01", alone, "2026-10-01", "2026-10-28")).toEqual({
      state: "until",
      deadline: "2026-10-29",
    });
    expect(dayKeep("2026-10-01", alone, "2026-10-01", "2026-10-29")).toEqual({
      state: "next",
    });
  });

  it("says nothing of a day with no counted set", () => {
    expect(
      dayKeep("2026-10-03", counted, "2026-10-29", "2026-10-29"),
    ).toBeUndefined();
  });
});

describe("months", () => {
  it("moves across years", () => {
    expect(shiftMonth("2026-11", 2)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftMonth("2026-10", 0)).toBe("2026-10");
  });

  it("keeps the asked month within the sessions, else shows the latest", () => {
    expect(chooseMonth("2026-10", "2026-10", "2026-11")).toBe("2026-10");
    expect(chooseMonth("2026-01", "2026-10", "2026-11")).toBe("2026-10");
    expect(chooseMonth("2027-03", "2026-10", "2026-11")).toBe("2026-11");
    expect(chooseMonth("2026-13", "2026-10", "2026-11")).toBe("2026-11");
    expect(chooseMonth("november", "2026-10", "2026-11")).toBe("2026-11");
    expect(chooseMonth(undefined, "2026-10", "2026-11")).toBe("2026-11");
  });

  it("lays a month out in weeks starting on Monday", () => {
    // 1 November 2026 is a Sunday.
    const weeks = monthGrid("2026-11");
    expect(weeks).toHaveLength(6);
    expect(weeks[0]).toEqual([
      null,
      null,
      null,
      null,
      null,
      null,
      "2026-11-01",
    ]);
    expect(weeks[5]).toEqual([
      "2026-11-30",
      null,
      null,
      null,
      null,
      null,
      null,
    ]);
    // February 2027 starts on a Monday and fills exactly four weeks.
    expect(monthGrid("2027-02")).toHaveLength(4);
    expect(monthGrid("2028-02").flat().filter(Boolean)).toHaveLength(29);
  });
});

describe("sessionDetail", () => {
  const set = (exercise: string, load: number, warmup = false) => ({
    date: "2026-11-20",
    exercise,
    load,
    reps: 8,
    rir: 2,
    duration: null,
    warmup,
  });
  const day = {
    date: "2026-11-20",
    times: ["10:12", "18:30"],
    workouts: 2,
    overall: undefined,
    muscles: ["Pecs"],
    exercises: 2,
    sets: 4,
    records: 1,
    keep: undefined,
  };
  const history = {
    ladder: LADDER,
    firstDay: dayOf("2026-11-17"),
    lastDay: dayOf("2026-11-20"),
    overall: [
      point("2026-11-17", "Bronze 1", 50),
      {
        ...point("2026-11-20", "Bronze 1", 60),
        split: [
          {
            exercise: "Bench",
            muscle: "Pecs",
            points: 12,
            cause: "better" as const,
          },
          {
            exercise: "Fly",
            muscle: "Pecs",
            points: -2,
            cause: "left" as const,
          },
        ],
      },
    ],
    muscles: [
      {
        muscle: "Pecs",
        curve: [
          point("2026-11-17", "Bronze 1", 50),
          {
            ...point("2026-11-20", "Bronze 2", 5),
            split: [
              {
                exercise: "Bench",
                muscle: "Pecs",
                points: 55,
                cause: "better" as const,
              },
            ],
          },
        ],
      },
    ],
  };
  const ranked: string[] = [];
  const detail = sessionDetail({
    day,
    timed: [
      { startedAt: "2026-11-20T10:12", set: set("Bench", 40, true) },
      { startedAt: "2026-11-20T10:12", set: set("Bench", 60) },
      { startedAt: "2026-11-20T10:12", set: set("Curl", 12) },
      { startedAt: "2026-11-20T18:30", set: set("Bench", 70) },
    ],
    history,
    records: [
      {
        exercise: "Bench",
        muscle: "Pecs",
        measure: "1rm",
        value: 88,
        previous: 80,
        previousDate: "2026-11-17",
      },
    ],
    count: (s) =>
      s.exercise === "Bench" && s.load !== null ? s.load + 20 : undefined,
    rankOf: (exercise, sets) => {
      ranked.push(`${exercise}:${sets.map((s) => s.load).join(",")}`);
      return exercise === "Bench"
        ? { kind: "ranked", rank: "Bronze 1", points: 70, best: 1 }
        : undefined;
    },
  });

  it("splits the day by workout, warm-ups left out, loads as counted", () => {
    expect(detail.workouts.map((w) => w.time)).toEqual(["10:12", "18:30"]);
    expect(
      detail.workouts.map((w) => w.exercises.map((e) => e.exercise)),
    ).toEqual([["Bench", "Curl"], ["Bench"]]);
    expect(detail.workouts[0]?.exercises[0]?.sets).toEqual([
      { ...set("Bench", 60), counted: 80 },
    ]);
  });

  it("ranks an exercise on its sets of the whole day and gives the rest once", () => {
    expect(ranked).toEqual(["Bench:60,70", "Curl:12"]);
    const [first, curl] = detail.workouts[0]?.exercises ?? [];
    const again = detail.workouts[1]?.exercises[0];
    expect(first?.first).toBe(true);
    expect(first?.share?.points).toBe(12);
    // Its share of the Pecs change, from the muscle curve of the same day.
    expect(first?.muscleShare?.points).toBe(55);
    expect(first?.record?.value).toBe(88);
    // The best set is the second of the day, in the evening workout.
    expect(first?.rank).toEqual({
      kind: "ranked",
      rank: "Bronze 1",
      points: 70,
      best: -1,
    });
    expect(curl?.share).toBeUndefined();
    expect(curl?.muscleShare).toBeUndefined();
    expect(again).toEqual({
      exercise: "Bench",
      sets: [{ ...set("Bench", 70), counted: 90 }],
      first: false,
    });
  });

  it("gives each muscle its rank that day, and the other changes", () => {
    expect(detail.muscles).toEqual([
      {
        muscle: "Pecs",
        rank: { rank: "Bronze 2", points: 5, change: 55, move: "up" },
      },
    ]);
    expect(detail.others.map((s) => s.exercise)).toEqual(["Fly"]);
  });
});

describe("muscleAnchor", () => {
  it("writes plain letters", () => {
    expect(muscleAnchor("Épaules")).toBe("muscle-epaules");
    expect(muscleAnchor("Bas du dos")).toBe("muscle-bas-du-dos");
  });
});
