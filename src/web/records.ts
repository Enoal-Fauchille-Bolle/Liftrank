import {
  compareCodePoints,
  performance,
  type IsoDate,
  type Measure,
  type RankingData,
} from "../ranking/index.ts";

/** A performance that beats every earlier session of the same exercise. */
export interface PersonalRecord {
  readonly exercise: string;
  readonly muscle: string;
  readonly measure: Measure;
  readonly value: number;
  /** The best of the earlier sessions, and the date of the first session that reached it. */
  readonly previous: number;
  readonly previousDate: IsoDate;
}

/** The records of one session date. */
export interface RecordDay {
  readonly date: IsoDate;
  readonly records: readonly PersonalRecord[];
}

// Values are shown to one decimal, so a smaller gain would read as no gain at all.
const tenths = (n: number) => Math.round(n * 10);

/**
 * Best performance of each exercise on each date, keyed by catalog name. Warm-ups and
 * sets the ranking cannot measure are left out, as in the ranking.
 */
export function bestsByDate(
  data: RankingData,
): Map<IsoDate, Map<string, number>> {
  const byDate = new Map<IsoDate, Map<string, number>>();
  for (const set of data.sets) {
    const exercise = data.exercises.get(set.exercise);
    if (exercise === undefined || exercise.measure === null || set.warmup) {
      continue;
    }
    const outcome = performance(set, exercise, data);
    if ("reason" in outcome) continue;
    const day = byDate.get(set.date) ?? new Map<string, number>();
    day.set(
      exercise.name,
      Math.max(day.get(exercise.name) ?? 0, outcome.value),
    );
    byDate.set(set.date, day);
  }
  return byDate;
}

/**
 * Session dates with at least one record, newest first. A record needs an earlier
 * session to beat, so the first session of an exercise sets none.
 */
export function findRecords(data: RankingData): RecordDay[] {
  const byDate = bestsByDate(data);
  const best = new Map<string, { value: number; date: IsoDate }>();
  const days: RecordDay[] = [];
  for (const date of [...byDate.keys()].sort(compareCodePoints)) {
    const records: PersonalRecord[] = [];
    for (const [name, value] of byDate.get(date) ?? []) {
      const before = best.get(name);
      if (before !== undefined && tenths(value) <= tenths(before.value)) {
        continue;
      }
      best.set(name, { value, date });
      const exercise = data.exercises.get(name);
      if (before === undefined || exercise?.measure == null) continue;
      records.push({
        exercise: name,
        muscle: exercise.muscle,
        measure: exercise.measure,
        value,
        previous: before.value,
        previousDate: before.date,
      });
    }
    if (records.length > 0) {
      records.sort((a, b) => compareCodePoints(a.exercise, b.exercise));
      days.push({ date, records });
    }
  }
  return days.reverse();
}
