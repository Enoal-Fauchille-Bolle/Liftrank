import {
  addDays,
  compareCodePoints,
  WINDOW_DAYS,
  type IsoDate,
  type WorkoutSet,
} from "../ranking/index.ts";
import { compareFrench } from "./collate.ts";
import {
  pointsChange,
  type Curve,
  type History,
  type LoggedSet,
  type SessionExercise,
  type SessionRank,
  type Share,
} from "./history.ts";
import type { PersonalRecord, RecordDay } from "./records.ts";

/** A calendar month, `YYYY-MM`. */
export type Month = string;

/** The overall rank after a session day, and how it moved since the previous one. */
export interface DayRank {
  readonly rank: string;
  readonly points: number;
  /** Points counted across ranks since the previous point; absent at the first one. */
  readonly change: number | undefined;
  readonly move: "up" | "down" | "same";
}

/** What the list and the calendar show for one session day. */
export interface SessionDay {
  readonly date: IsoDate;
  /** `HH:MM` of each workout that has a time, oldest first. */
  readonly times: readonly string[];
  readonly workouts: number;
  /** Absent when the day has no overall rank, such as before the first body weight. */
  readonly overall: DayRank | undefined;
  /** Muscles worked, in French order. */
  readonly muscles: readonly string[];
  readonly exercises: number;
  readonly sets: number;
  readonly records: number;
  /** Absent when no set of the day counts, such as a day taken out of the ranking. */
  readonly keep: DayKeep | undefined;
}

/**
 * Whether a day still counts toward the current ranks. They look back 28 days from the
 * last counted session (docs/methods.md, Ranking, step 1), so not training never drops a
 * day: only a session logged on `deadline` or later does.
 */
export type DayKeep =
  | { readonly state: "until"; readonly deadline: IsoDate }
  /** The deadline has passed with no session since: the next session drops it. */
  | { readonly state: "next" }
  | { readonly state: "out" };

/** What `dayKeep` needs: the counted sets (marks applied) and the server's day. */
export interface Keeping {
  readonly sets: readonly Pick<WorkoutSet, "date">[];
  readonly today: IsoDate;
}

export function dayKeep(
  date: IsoDate,
  counted: ReadonlySet<IsoDate>,
  latest: IsoDate,
  today: IsoDate,
): DayKeep | undefined {
  if (!counted.has(date)) return undefined;
  const deadline = addDays(date, WINDOW_DAYS);
  if (latest >= deadline) return { state: "out" };
  return today >= deadline ? { state: "next" } : { state: "until", deadline };
}

// A file without times stores its sessions at midnight, so that hour means "no time".
export const UNTIMED = "00:00";

/**
 * One entry per session day, newest first. `starts` gives the workouts of each day and
 * `sessions` its working sets; the overall curve and records come from the ranking.
 */
export function sessionDays(
  starts: ReadonlyMap<IsoDate, readonly string[]>,
  sessions: ReadonlyMap<IsoDate, readonly SessionExercise[]>,
  overall: Curve,
  ladder: readonly string[],
  records: readonly RecordDay[],
  keeping: Keeping,
): SessionDay[] {
  const ranks = dayRanks(overall, ladder);
  const recordCounts = new Map(records.map((d) => [d.date, d.records.length]));
  const counted = new Set(keeping.sets.map((s) => s.date));
  const latest = [...counted].reduce((a, b) => (b > a ? b : a), "");
  return [...starts]
    .sort(([a], [b]) => compareCodePoints(b, a))
    .map(([date, list]) => {
      const done = sessions.get(date) ?? [];
      return {
        date,
        times: list.map((s) => s.slice(11)).filter((time) => time !== UNTIMED),
        workouts: list.length,
        overall: ranks.get(date),
        muscles: [...new Set(done.map((e) => e.muscle).filter((m) => m))].sort(
          compareFrench,
        ),
        exercises: done.length,
        sets: done.reduce((sum, e) => sum + e.sets, 0),
        records: recordCounts.get(date) ?? 0,
        keep: dayKeep(date, counted, latest, keeping.today),
      };
    });
}

/** The rank of each point of a curve, with its change since the previous point. */
function dayRanks(curve: Curve, ladder: readonly string[]) {
  const ranks = new Map<IsoDate, DayRank>();
  curve.forEach((point, i) => {
    const previous = curve[i - 1];
    const from = ladder.indexOf(previous?.rank ?? "");
    const to = ladder.indexOf(point.rank);
    ranks.set(point.date, {
      rank: point.rank,
      points: point.points,
      change:
        previous === undefined
          ? undefined
          : pointsChange(ladder, previous, point),
      move:
        previous === undefined || from === to
          ? "same"
          : to > from
            ? "up"
            : "down",
    });
  });
  return ranks;
}

/** One exercise of one workout, as the day page shows it. */
export interface DayExercise {
  readonly exercise: string;
  /** Working sets of this workout, warm-ups left out. */
  readonly sets: readonly LoggedSet[];
  /**
   * The rest is given once a day, at the exercise's first workout, because the ranking
   * counts the day as a whole: its share of the overall change, the rank of its best set
   * of the day (with `best` pointing into `sets` only when that set is here), its record.
   */
  readonly first: boolean;
  /** Why the exercise is taken out of the ranking or put back, when a mark says so. */
  readonly label?: string | undefined;
  readonly share?: Share | undefined;
  /** Its share of its muscle's change that day. */
  readonly muscleShare?: Share | undefined;
  readonly rank?: SessionRank | undefined;
  readonly record?: PersonalRecord | undefined;
}

export interface DayWorkout {
  readonly startedAt: string;
  /** `HH:MM`, absent for a workout imported without a time. */
  readonly time: string | undefined;
  /** Taken out of the ranking. */
  readonly out: boolean;
  readonly exercises: readonly DayExercise[];
}

/** Everything the page of one session day shows. */
export interface SessionDetail {
  readonly day: SessionDay;
  readonly muscles: readonly {
    readonly muscle: string;
    readonly rank: DayRank | undefined;
    /** Without a rank because of the marks: the rank it would have with every set. */
    readonly would?: DayRank | undefined;
  }[];
  /** Without an overall rank because of the marks: the one it would have. */
  readonly wouldOverall?: DayRank | undefined;
  readonly workouts: readonly DayWorkout[];
  /** Exercises not done that day that still moved the overall rank, largest first. */
  readonly others: readonly Share[];
}

/**
 * The page of one session day. `timed` holds the day's sets with their workout start;
 * `count` gives the load the ranking counts for a set, and `rankOf` ranks the working sets
 * of one exercise over the whole day.
 */
export function sessionDetail(input: {
  readonly day: SessionDay;
  readonly timed: readonly { startedAt: string; set: LoggedSet }[];
  readonly history: History | null;
  /** The history with every set, when marks take some out. */
  readonly would?: History | null | undefined;
  readonly workoutOut?: (startedAt: string) => boolean;
  readonly exerciseLabel?: (exercise: string) => string | undefined;
  readonly records: readonly PersonalRecord[];
  readonly count: (set: WorkoutSet) => number | undefined;
  readonly rankOf: (
    exercise: string,
    sets: readonly LoggedSet[],
  ) => SessionRank | undefined;
}): SessionDetail {
  const { day, history } = input;
  const ladder = history?.ladder ?? [];
  const logged = (set: LoggedSet): LoggedSet => {
    const counted = input.count(set);
    return counted === undefined ? set : { ...set, counted };
  };

  // Working sets by workout, then by exercise, both in the order they were recorded.
  const workouts = new Map<string, Map<string, LoggedSet[]>>();
  const wholeDay = new Map<string, LoggedSet[]>();
  for (const { startedAt, set } of input.timed) {
    if (set.warmup) continue;
    const workout = workouts.get(startedAt) ?? new Map<string, LoggedSet[]>();
    const kept = logged(set);
    workout.set(set.exercise, [...(workout.get(set.exercise) ?? []), kept]);
    workouts.set(startedAt, workout);
    wholeDay.set(set.exercise, [...(wholeDay.get(set.exercise) ?? []), kept]);
  }

  const split = history?.overall.find((p) => p.date === day.date)?.split ?? [];
  const shares = new Map(split.map((s) => [s.exercise, s]));
  // Each exercise belongs to one muscle, so its muscle share is found by its name alone.
  const muscleShares = new Map(
    (history?.muscles ?? []).flatMap(
      (m) =>
        m.curve
          .find((p) => p.date === day.date)
          ?.split?.map((s) => [s.exercise, s] as const) ?? [],
    ),
  );
  const records = new Map(input.records.map((r) => [r.exercise, r]));
  const seen = new Set<string>();
  const detailed: DayWorkout[] = [...workouts].map(([startedAt, exercises]) => {
    const time = startedAt.slice(11);
    return {
      startedAt,
      time: time === UNTIMED ? undefined : time,
      out: input.workoutOut?.(startedAt) ?? false,
      exercises: [...exercises].map(([exercise, sets]): DayExercise => {
        // A workout taken out decides for every set in it: its heading says so.
        const label = input.workoutOut?.(startedAt)
          ? undefined
          : input.exerciseLabel?.(exercise);
        if (seen.has(exercise)) return { exercise, sets, first: false, label };
        seen.add(exercise);
        const rank = input.rankOf(exercise, wholeDay.get(exercise) ?? sets);
        return {
          exercise,
          sets,
          first: true,
          label,
          share: shares.get(exercise),
          muscleShare: muscleShares.get(exercise),
          // The best set of the day sits here only when its index falls in these sets.
          rank:
            rank?.kind === "ranked" && rank.best >= sets.length
              ? { ...rank, best: -1 }
              : rank,
          record: records.get(exercise),
        };
      }),
    };
  });

  const muscleRanks = new Map(
    (history?.muscles ?? []).map((m) => [
      m.muscle,
      dayRanks(m.curve, ladder).get(day.date),
    ]),
  );
  const would = input.would ?? null;
  const wouldMuscles = new Map(
    (would?.muscles ?? []).map((m) => [
      m.muscle,
      dayRanks(m.curve, ladder).get(day.date),
    ]),
  );
  return {
    day,
    muscles: day.muscles.map((muscle) => {
      const rank = muscleRanks.get(muscle);
      return {
        muscle,
        rank,
        would: rank === undefined ? wouldMuscles.get(muscle) : undefined,
      };
    }),
    wouldOverall:
      day.overall === undefined && would !== null
        ? dayRanks(would.overall, ladder).get(day.date)
        : undefined,
    workouts: detailed,
    others: split
      .filter((s) => !wholeDay.has(s.exercise))
      .sort((a, b) => Math.abs(b.points) - Math.abs(a.points)),
  };
}

/** The id of a muscle's line on the day page, which the Évolution charts link to. */
export const muscleAnchor = (muscle: string) =>
  `muscle-${muscle
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")}`;

/** The address of a session day's page. */
export const sessionPath = (date: IsoDate) => `/sessions/${date}`;

const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;

/** The month of a date. */
export const monthOf = (date: IsoDate): Month => date.slice(0, 7);

/** The month `count` months after `month` (before when negative). */
export function shiftMonth(month: Month, count: number): Month {
  const [year = 0, index = 1] = month.split("-").map(Number);
  const total = year * 12 + (index - 1) + count;
  const y = Math.floor(total / 12);
  return `${String(y).padStart(4, "0")}-${String(total - y * 12 + 1).padStart(2, "0")}`;
}

/**
 * The month to show for an address: the one asked when it is a real month, brought within
 * `first`..`last`; the last one otherwise.
 */
export function chooseMonth(
  asked: string | undefined,
  first: Month,
  last: Month,
): Month {
  if (asked === undefined || !MONTH.test(asked)) return last;
  if (asked < first) return first;
  return asked > last ? last : asked;
}

/**
 * The weeks of a month, Monday first: each holds 7 dates, `null` for the days of the
 * neighbouring months.
 */
export function monthGrid(month: Month): (IsoDate | null)[][] {
  const start = Date.parse(`${month}-01T00:00:00Z`);
  // 0 for Monday, 6 for Sunday.
  const offset = (new Date(start).getUTCDay() + 6) % 7;
  const next = Date.parse(`${shiftMonth(month, 1)}-01T00:00:00Z`);
  const days = Math.round((next - start) / 86_400_000);
  const cells: (IsoDate | null)[] = [
    ...Array<null>(offset).fill(null),
    ...Array.from({ length: days }, (_, i) =>
      new Date(start + i * 86_400_000).toISOString().slice(0, 10),
    ),
  ];
  while (cells.length % 7 !== 0) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, w) =>
    cells.slice(w * 7, w * 7 + 7),
  );
}
