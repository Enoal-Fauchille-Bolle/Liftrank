import { compareCodePoints, type IsoDate } from "../ranking/index.ts";
import { compareFrench } from "./collate.ts";
import { pointsChange, type Curve, type SessionExercise } from "./history.ts";
import type { RecordDay } from "./records.ts";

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
}

// A file without times stores its sessions at midnight, so that hour means "no time".
const UNTIMED = "00:00";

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
): SessionDay[] {
  const ranks = new Map<IsoDate, DayRank>();
  overall.forEach((point, i) => {
    const previous = overall[i - 1];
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
  const recordCounts = new Map(records.map((d) => [d.date, d.records.length]));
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
      };
    });
}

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
