import {
  compareCodePoints,
  type IsoDate,
  type RankingSnapshot,
  type RankScale,
} from "../ranking/index.ts";

/** One session date on one curve. */
export interface CurvePoint {
  readonly date: IsoDate;
  /** Days since 1970-01-01, to place the point in calendar time. */
  readonly day: number;
  readonly rank: string;
  readonly points: number;
  /** Position of the rank on the ladder plus its points as a fraction of one rank. */
  readonly height: number;
}

export type Curve = readonly CurvePoint[];

export interface History {
  /** Rank names from the lowest to the highest: the vertical axis of every chart. */
  readonly ladder: readonly string[];
  readonly firstDay: number;
  readonly lastDay: number;
  readonly overall: Curve;
  readonly muscles: readonly {
    readonly muscle: string;
    readonly curve: Curve;
  }[];
}

/** Rank names in order, whatever the kind of scale. */
export function rankLadder(scale: RankScale): string[] {
  return scale.basis === "percentile"
    ? scale.ranks.map((r) => r.name)
    : [...scale.levels.flatMap((l) => l.divisions), scale.top];
}

export const dayOf = (date: IsoDate) =>
  Date.parse(`${date}T00:00:00Z`) / 86_400_000;
export const dateOf = (day: number): IsoDate =>
  new Date(day * 86_400_000).toISOString().slice(0, 10);

/** Curves of the overall rank and of each muscle, one point per session date. */
export function buildHistory(
  snapshots: readonly RankingSnapshot[],
  scale: RankScale,
): History | null {
  const first = snapshots[0];
  const last = snapshots.at(-1);
  if (first === undefined || last === undefined) return null;
  const ladder = rankLadder(scale);

  const point = (
    date: IsoDate,
    rank: string,
    points: number,
  ): CurvePoint | undefined => {
    const index = ladder.indexOf(rank);
    return index < 0
      ? undefined
      : { date, day: dayOf(date), rank, points, height: index + points / 100 };
  };

  const overall: CurvePoint[] = [];
  const muscles = new Map<string, CurvePoint[]>();
  for (const snapshot of snapshots) {
    for (const row of snapshot.rows) {
      if (row.kind !== "overall" && row.kind !== "muscle") continue;
      const p = point(snapshot.referenceDate, row.rank, row.points);
      if (p === undefined) continue;
      if (row.kind === "overall") overall.push(p);
      else muscles.set(row.muscle, [...(muscles.get(row.muscle) ?? []), p]);
    }
  }
  return {
    ladder,
    firstDay: dayOf(first.referenceDate),
    lastDay: dayOf(last.referenceDate),
    overall,
    muscles: [...muscles]
      .sort(([a], [b]) => compareCodePoints(a, b))
      .map(([muscle, curve]) => ({ muscle, curve })),
  };
}

/** `2026-03-02` becomes `02/03/2026`. */
export const frenchDate = (iso: IsoDate) => iso.split("-").reverse().join("/");
