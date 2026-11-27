import {
  compareCodePoints,
  comparableLoad,
  type DatedBodyweight,
  type IsoDate,
  type Measure,
  type RankingData,
} from "../ranking/index.ts";
import { counts } from "../db/marks.ts";
import type { MarkedSet } from "../db/ranking-data.ts";
import { compareFrench } from "./collate.ts";
import { dayOf, type LoggedSet, type PerformancePoint } from "./history.ts";
import { loggedSet } from "./marks.ts";
import { bestsByDate, findRecords, type RecordDay } from "./records.ts";
import { UNTIMED } from "./sessions.ts";

/** The parts of the export, in the order the document prints them. */
export const EXPORT_PARTS = [
  "bests",
  "evolution",
  "sessions",
  "records",
  "bodyweight",
] as const;
export type ExportPart = (typeof EXPORT_PARTS)[number];

/** The ready-made periods, then the one typed as two dates. */
export const PERIODS = ["1m", "3m", "1y", "all", "custom"] as const;
export type PeriodChoice = (typeof PERIODS)[number];

/** What the export page sends, read from the address of the printable page. */
export interface ExportChoices {
  readonly parts: ReadonlySet<ExportPart>;
  readonly charts: boolean;
  readonly tables: boolean;
  readonly period: PeriodChoice;
  /** Typed dates, used only with the custom period; either may be missing. */
  readonly from: IsoDate | undefined;
  readonly to: IsoDate | undefined;
  /** The name shown in the title, empty for none. */
  readonly name: string;
  /** Whether « Séances » also lists the sets taken out of the ranking. */
  readonly removed: boolean;
  /** Exercises kept: every one, only those listed, or every one but those listed. */
  readonly exercises:
    | { readonly kind: "all" }
    | { readonly kind: "only" | "skip"; readonly names: ReadonlySet<string> };
}

/** The longest name kept, so a pasted text cannot fill the title. */
export const NAME_MAX_LENGTH = 80;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const isDate = (s: string | undefined): s is IsoDate =>
  s !== undefined && ISO_DATE.test(s) && !Number.isNaN(Date.parse(s));

/** The choices in an address; anything unknown is ignored. */
export function parseExportChoices(
  values: (name: string) => readonly string[],
): ExportChoices {
  const first = (name: string) => values(name)[0];
  const parts = new Set(EXPORT_PARTS.filter((p) => values("part").includes(p)));
  const period = PERIODS.find((p) => p === first("period")) ?? "all";
  const from = first("from");
  const to = first("to");
  const only = values("ex");
  const skip = values("skip");
  return {
    parts,
    charts: first("charts") === "1",
    tables: first("tables") === "1",
    period,
    from: isDate(from) ? from : undefined,
    to: isDate(to) ? to : undefined,
    name: (first("name") ?? "").trim().slice(0, NAME_MAX_LENGTH),
    removed: first("removed") === "1",
    exercises:
      only.length > 0
        ? { kind: "only", names: new Set(only) }
        : skip.length > 0
          ? { kind: "skip", names: new Set(skip) }
          : { kind: "all" },
  };
}

/** Both ends included; a missing end leaves that side open. */
export interface DateRange {
  readonly from: IsoDate | undefined;
  readonly to: IsoDate | undefined;
}

/** `date` moved by whole months, on the last day of the month when it has fewer days. */
export function shiftMonths(date: IsoDate, months: number): IsoDate {
  const [year = 0, month = 1, day = 1] = date.split("-").map(Number);
  const total = year * 12 + (month - 1) + months;
  const y = Math.floor(total / 12);
  const m = total - y * 12;
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(day, last)))
    .toISOString()
    .slice(0, 10);
}

const PERIOD_MONTHS: Record<"1m" | "3m" | "1y", number> = {
  "1m": 1,
  "3m": 3,
  "1y": 12,
};

/** The dates a period covers; two typed dates in the wrong order are swapped. */
export function periodRange(choices: ExportChoices, today: IsoDate): DateRange {
  const { period } = choices;
  if (period === "all") return { from: undefined, to: undefined };
  if (period === "custom") {
    const { from, to } = choices;
    return from !== undefined && to !== undefined && from > to
      ? { from: to, to: from }
      : { from, to };
  }
  return { from: shiftMonths(today, -PERIOD_MONTHS[period]), to: today };
}

const within = (range: DateRange, date: IsoDate) =>
  (range.from === undefined || date >= range.from) &&
  (range.to === undefined || date <= range.to);

/** Whether the choices keep an exercise. */
export function keepsExercise(
  choices: ExportChoices,
  exercise: string,
): boolean {
  const { exercises } = choices;
  if (exercises.kind === "all") return true;
  const listed = exercises.names.has(exercise);
  return exercises.kind === "only" ? listed : !listed;
}

/** Exercises under their muscle, both in alphabetical order. */
export interface MuscleGroup<T> {
  /** Empty for exercises the catalog does not know. */
  readonly muscle: string;
  readonly items: readonly T[];
}

/** Groups by muscle, muscles then exercises in French alphabetical order; unknown last. */
function byMuscle<T extends { readonly exercise: string }>(
  items: readonly T[],
  muscleOf: (exercise: string) => string,
): MuscleGroup<T>[] {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const muscle = muscleOf(item.exercise);
    groups.set(muscle, [...(groups.get(muscle) ?? []), item]);
  }
  return [...groups]
    .sort(([a], [b]) => (a === "" ? 1 : b === "" ? -1 : compareFrench(a, b)))
    .map(([muscle, list]) => ({
      muscle,
      items: list.sort((a, b) => compareFrench(a.exercise, b.exercise)),
    }));
}

/** Every exercise with a working set, for the boxes of the export page. */
export function exerciseGroups(
  data: RankingData,
  sets: readonly MarkedSet[],
): MuscleGroup<{ readonly exercise: string }>[] {
  const names = new Set(
    sets.filter((s) => !s.set.warmup).map((s) => s.set.exercise),
  );
  return byMuscle(
    [...names].map((exercise) => ({ exercise })),
    (name) => data.exercises.get(name)?.muscle ?? "",
  );
}

/** The best performance of an exercise over the period, and the first date it was done. */
export interface ExportBest {
  readonly exercise: string;
  readonly measure: Measure;
  readonly value: number;
  readonly date: IsoDate;
}

/** The best set of each session of an exercise, oldest first. */
export interface ExportEvolution {
  readonly exercise: string;
  readonly measure: Measure;
  readonly points: readonly PerformancePoint[];
}

/** One exercise of one workout: its working sets in the order they were recorded. */
export interface ExportExercise {
  readonly exercise: string;
  readonly sets: readonly LoggedSet[];
}

export interface ExportWorkout {
  /** Start time, absent for a workout without one. */
  readonly time: string | undefined;
  readonly exercises: readonly ExportExercise[];
}

export interface ExportDay {
  readonly date: IsoDate;
  readonly workouts: readonly ExportWorkout[];
}

/** What the printable page shows: one entry per part ticked, nothing about ranks. */
export interface ExportDocument {
  readonly name: string;
  readonly range: DateRange;
  readonly charts: boolean;
  readonly tables: boolean;
  readonly bests?: readonly MuscleGroup<ExportBest>[];
  readonly evolution?: readonly MuscleGroup<ExportEvolution>[];
  /** Newest first, as on the « Séances » page. */
  readonly sessions?: readonly ExportDay[];
  /** Newest first, as on the « Records » page. */
  readonly records?: readonly RecordDay[];
  /** Newest first, as in the settings. */
  readonly bodyweights?: readonly DatedBodyweight[];
}

// Values are shown to one decimal, as on the records page.
const tenths = (n: number) => Math.round(n * 10);

/**
 * The export. `data` has the marks applied, so records, bests and evolution are the
 * app's own; `sets` holds every stored set with its mark, for « Séances ».
 */
export function buildExport(input: {
  readonly choices: ExportChoices;
  readonly data: RankingData;
  readonly sets: readonly MarkedSet[];
  readonly today: IsoDate;
}): ExportDocument {
  const { choices, data } = input;
  const range = periodRange(choices, input.today);
  const keep = (exercise: string) => keepsExercise(choices, exercise);
  const muscleOf = (name: string) => data.exercises.get(name)?.muscle ?? "";
  const { parts } = choices;
  const evolution =
    parts.has("evolution") && (choices.charts || choices.tables);

  // Best of each session of each exercise, within the period, oldest first.
  const curves = new Map<string, PerformancePoint[]>();
  if (parts.has("bests") || evolution) {
    const byDate = [...bestsByDate(data)].sort(([a], [b]) =>
      compareCodePoints(a, b),
    );
    for (const [date, bests] of byDate) {
      if (!within(range, date)) continue;
      for (const [name, value] of bests) {
        if (!keep(name)) continue;
        curves.set(name, [
          ...(curves.get(name) ?? []),
          { date, day: dayOf(date), value },
        ]);
      }
    }
  }
  const measured = [...curves].flatMap(([exercise, points]) => {
    const measure = data.exercises.get(exercise)?.measure;
    return measure == null ? [] : [{ exercise, measure, points }];
  });

  return {
    name: choices.name,
    range,
    charts: choices.charts,
    tables: choices.tables,
    ...(parts.has("bests") && {
      bests: byMuscle(
        measured.map(({ exercise, measure, points }) => {
          // The first session that reached the best, compared to one decimal.
          const best = points.reduce((a, b) =>
            tenths(b.value) > tenths(a.value) ? b : a,
          );
          return { exercise, measure, value: best.value, date: best.date };
        }),
        muscleOf,
      ),
    }),
    ...(evolution && { evolution: byMuscle(measured, muscleOf) }),
    ...(parts.has("sessions") && {
      sessions: exportDays(input.sets, data, choices, range),
    }),
    ...(parts.has("records") && {
      records: findRecords(data)
        .filter((day) => within(range, day.date))
        .map((day) => ({
          date: day.date,
          records: day.records.filter((r) => keep(r.exercise)),
        }))
        .filter((day) => day.records.length > 0),
    }),
    ...(parts.has("bodyweight") && {
      bodyweights: data.bodyweights
        .filter((w) => within(range, w.date))
        .sort((a, b) => compareCodePoints(b.date, a.date)),
    }),
  };
}

/** The session days of the period, newest first, as the day pages show their sets. */
function exportDays(
  sets: readonly MarkedSet[],
  data: RankingData,
  choices: ExportChoices,
  range: DateRange,
): ExportDay[] {
  // Loads as the ranking counts them, such as plates plus the bar, as on the day page.
  const logged = (s: MarkedSet): LoggedSet => {
    const set = loggedSet(s);
    if (data.exercises.get(set.exercise)?.measure !== "1rm") return set;
    if (set.load === null) return set;
    const load = comparableLoad(set, data.loadRules, data.emptyWeights);
    return "value" in load && load.value !== set.load
      ? { ...set, counted: load.value }
      : set;
  };
  // Day, then workout start, then exercise, each in the order the sets were recorded.
  const days = new Map<IsoDate, Map<string, Map<string, LoggedSet[]>>>();
  for (const s of sets) {
    const { set } = s;
    if (set.warmup || !within(range, set.date)) continue;
    if (!keepsExercise(choices, set.exercise)) continue;
    if (!choices.removed && !counts(s.mark)) continue;
    const day =
      days.get(set.date) ?? new Map<string, Map<string, LoggedSet[]>>();
    const workout = day.get(s.startedAt) ?? new Map<string, LoggedSet[]>();
    workout.set(set.exercise, [
      ...(workout.get(set.exercise) ?? []),
      logged(s),
    ]);
    day.set(s.startedAt, workout);
    days.set(set.date, day);
  }
  return [...days]
    .sort(([a], [b]) => compareCodePoints(b, a))
    .map(([date, workouts]) => ({
      date,
      workouts: [...workouts]
        .sort(([a], [b]) => compareCodePoints(a, b))
        .map(([startedAt, exercises]) => {
          const time = startedAt.slice(11);
          return {
            time: time === UNTIMED ? undefined : time,
            exercises: [...exercises].map(([exercise, list]) => ({
              exercise,
              sets: list,
            })),
          };
        }),
    }));
}
