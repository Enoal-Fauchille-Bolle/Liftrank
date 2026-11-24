import {
  addDays,
  latestSetDate,
  rankAt,
  WINDOW_DAYS,
  type IsoDate,
  type RankingData,
  type RankingSnapshot,
} from "../ranking/index.ts";
import { currentRanks } from "./current-ranks.ts";
import { buildHistory, type Curve, type CurvePoint } from "./history.ts";

/**
 * The overall rank if the next session is logged on a later date and beats no record.
 * The ranks look back 28 days from the last session (docs/methods.md, Ranking, step 1),
 * so a later session pushes the oldest sets out: the rank can drop, or rise when a weak
 * exercise or muscle leaves its mean.
 */
export interface Future {
  /** First day of the current window. */
  readonly windowStart: IsoDate;
  /** The overall rank now, with the latest body weight, as the current ranks give it. */
  readonly now: CurvePoint;
  /**
   * One point per date the overall rank changes, its `split` naming the exercises that
   * cause it. The rank of a point holds until the day before the next one.
   */
  readonly steps: Curve;
  /** First date from which nothing is ranked any more. */
  readonly end: IsoDate;
}

type Ranked = Pick<CurvePoint, "rank" | "points">;

const overallOf = (s: RankingSnapshot): Ranked | undefined =>
  s.rows.find((r) => r.kind === "overall");

const same = (a: Ranked, b: Ranked) =>
  a.rank === b.rank && a.points === b.points;

/** `null` when nothing is ranked now, so there is nothing to lose. */
export function future(data: RankingData): Future | null {
  if (data.sets.length === 0) return null;
  const now = currentRanks(data);
  const first = overallOf(now);
  if (first === undefined) return null;
  const last = latestSetDate(data);
  const weight = data.bodyweights.at(-1)?.date;

  const kept: RankingSnapshot[] = [now];
  let shown = first;
  let end = addDays(last, WINDOW_DAYS);
  // After `WINDOW_DAYS` days every logged set is out of the window, so the loop ends.
  for (let day = 1; day <= WINDOW_DAYS; day++) {
    const date = addDays(last, day);
    const snapshot = rankAt(
      data,
      date,
      weight === undefined ? {} : { bodyweightDate: weight },
    );
    const overall = overallOf(snapshot);
    if (overall === undefined) {
      end = date;
      break;
    }
    if (!same(overall, shown)) {
      kept.push(snapshot);
      shown = overall;
    }
  }

  const built = buildHistory(kept, data.scale);
  const [point, ...steps] = built?.overall ?? [];
  if (point === undefined) return null;
  return { windowStart: now.windowStart, now: point, steps, end };
}
