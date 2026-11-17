import type { RankEmblem } from "../../reference/types.ts";
import {
  WINDOW_DAYS,
  type RankedExercise,
  type RankingRow,
  type RankingSnapshot,
} from "../../ranking/index.ts";
import { compareFrench } from "../collate.ts";
import type { OutOfWindowExercise } from "../current-ranks.ts";
import { frenchDate } from "../history.ts";
import { strings } from "../strings.ts";
import { Emblem, GaugePlate, rankColor, rankStyle } from "./emblem.tsx";
import { exercisePath } from "./exercise.tsx";
import { Layout } from "./layout.tsx";
import { MissingData } from "./missing.tsx";

/** What the home page can show: a ranking, or why there is none. */
export type HomeRanking =
  | {
      readonly state: "ready";
      readonly snapshot: RankingSnapshot;
      /** Exercises with no set in the window, listed only to link to their page. */
      readonly outOfWindow: readonly OutOfWindowExercise[];
      readonly emblems: ReadonlyMap<string, RankEmblem>;
      /** Rank names from the lowest to the highest. */
      readonly ladder: readonly string[];
    }
  | { readonly state: "no-reference" }
  | { readonly state: "no-sets" };

const numberFormat = new Intl.NumberFormat("fr-FR", {
  maximumFractionDigits: 1,
});

const dayMonth = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const dayMonthYear = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/** "18 oct.", with the year when it differs from the reference date's. */
function shortDate(iso: string, reference: string): string {
  const format =
    iso.slice(0, 4) === reference.slice(0, 4) ? dayMonth : dayMonthYear;
  return format.format(new Date(`${iso}T00:00:00Z`));
}

type Emblems = ReadonlyMap<string, RankEmblem>;
type Ladder = readonly string[];

/** The top rank has no points: its gauges are drawn full. */
const isTop = (ladder: Ladder, rank: string) => ladder.at(-1) === rank;

/** Ten slanted segments that fill with the points earned in the rank. */
export function Segments({
  points,
  top,
  color,
}: {
  points: number;
  top: boolean;
  color: string;
}) {
  const s = strings.home;
  return (
    <div
      class="segments"
      role="img"
      aria-label={top ? s.topRank : s.progress(points)}
    >
      {Array.from({ length: 10 }, (_, i) => {
        const fill = top ? 1 : Math.max(0, Math.min(1, (points - i * 10) / 10));
        return (
          <span
            class="seg"
            style={`--fill:${String(Math.round(fill * 100))}%;--rank:${color}`}
          ></span>
        );
      })}
    </div>
  );
}

type MuscleRow = Extract<RankingRow, { kind: "muscle" }>;

/**
 * The highest and the lowest muscle: rank first, then points; on a tie the
 * first in card order wins. None with fewer than two muscles.
 */
export function strongestAndWeakest(
  muscles: readonly MuscleRow[],
  ladder: Ladder,
): { strongest: MuscleRow; weakest: MuscleRow } | undefined {
  const [first, second] = muscles;
  if (first === undefined || second === undefined) return undefined;
  const score = (m: MuscleRow) => ladder.indexOf(m.rank) * 100 + m.points;
  let strongest = first;
  let weakest = first;
  for (const m of muscles) {
    if (score(m) > score(strongest)) strongest = m;
    if (score(m) < score(weakest)) weakest = m;
  }
  return { strongest, weakest };
}

function SideMuscle({
  label,
  muscle,
  emblems,
  ladder,
}: {
  label: string;
  muscle: MuscleRow;
  emblems: Emblems;
  ladder: Ladder;
}) {
  const s = strings.home;
  return (
    <div class="side-item">
      <Emblem rank={muscle.rank} emblem={emblems.get(muscle.rank)} size={44} />
      <span>
        <small>{label}</small>
        {muscle.muscle}
        <em>
          {s.sideRank(
            muscle.rank,
            isTop(ladder, muscle.rank) ? undefined : muscle.points,
          )}
        </em>
      </span>
    </div>
  );
}

function Hero({
  overall,
  date,
  emblems,
  ladder,
  muscles,
}: {
  overall: Extract<RankingRow, { kind: "overall" }>;
  date: string;
  emblems: Emblems;
  ladder: Ladder;
  muscles: readonly MuscleRow[];
}) {
  const s = strings.home;
  const index = ladder.indexOf(overall.rank);
  const next = index >= 0 ? ladder[index + 1] : undefined;
  const top = isTop(ladder, overall.rank);
  const emblem = emblems.get(overall.rank);
  const toNext =
    next === undefined ? undefined : s.toNext(100 - overall.points, next);
  const side = strongestAndWeakest(muscles, ladder);
  return (
    <section class="hero ranked" style={rankStyle(emblem)}>
      <div class="band" aria-hidden="true"></div>
      <div class="hero-body">
        <div class="hero-plate">
          <Emblem rank={overall.rank} emblem={emblem} size={168} big />
        </div>
        <div class="hero-text">
          <p class="eyebrow">{s.overallEyebrow}</p>
          <p class="rank-name">{overall.rank}</p>
          {top ? (
            <p class="score">
              <strong>{s.topRank}</strong>
            </p>
          ) : (
            <p class="score">
              <strong>{overall.points}</strong>
              <span>{s.outOf}</span>
            </p>
          )}
          <Segments
            points={overall.points}
            top={top}
            color={rankColor(emblem)}
          />
          {toNext !== undefined && (
            <p class="to-next">
              <strong>{toNext.points}</strong>
              {toNext.rest}
            </p>
          )}
        </div>
        {side !== undefined && (
          <div class="hero-side">
            <SideMuscle
              label={s.strongest}
              muscle={side.strongest}
              emblems={emblems}
              ladder={ladder}
            />
            <SideMuscle
              label={s.weakest}
              muscle={side.weakest}
              emblems={emblems}
              ladder={ladder}
            />
          </div>
        )}
      </div>
      <p class="as-of">{s.asOf(date, WINDOW_DAYS)}</p>
    </section>
  );
}

/** Every rank of the scale in its colour, folded under the overall rank; ranks ahead are faded. */
function RankLadder({
  current,
  emblems,
  ladder,
}: {
  current: string;
  emblems: Emblems;
  ladder: Ladder;
}) {
  const s = strings.home;
  const reached = ladder.indexOf(current);
  if (reached < 0) return null;
  return (
    <details class="all-ranks">
      <summary>
        {s.allRanks(ladder.length)}
        <span class="count">{s.unlocked(reached + 1, ladder.length)}</span>
      </summary>
      <ol>
        {ladder.map((rank, i) => {
          const state =
            i < reached ? "done" : i === reached ? "current" : "ahead";
          return (
            <li class={state}>
              {state === "current" && <span class="you">{s.you}</span>}
              <Emblem rank={rank} emblem={emblems.get(rank)} size={44} />
              <span class="name">{rank}</span>
            </li>
          );
        })}
      </ol>
    </details>
  );
}

function ExerciseLine({
  row,
  emblems,
  ladder,
}: {
  row: RankedExercise;
  emblems: Emblems;
  ladder: Ladder;
}) {
  const s = strings.home;
  const emblem = emblems.get(row.rank);
  const top = isTop(ladder, row.rank);
  return (
    <li>
      <a class="ex-link" href={exercisePath(row.exercise)}>
        <span class="ex">
          <span>{row.exercise}</span>
          <small>
            {row.measure === "time"
              ? s.duration(row.value)
              : `${numberFormat.format(row.value)} ${s.units[row.measure]}`}
          </small>
        </span>
        <span class="ex-rank">
          <Emblem rank={row.rank} emblem={emblem} size={22} />
          <span>{row.rank}</span>
          {!top && (
            <b>
              {row.points}
              <span class="visually-hidden"> {s.pointsUnit}</span>
            </b>
          )}
        </span>
        <span
          class="mini"
          style={`--fill:${String(top ? 100 : row.points)}%;--rank:${rankColor(emblem)}`}
        ></span>
      </a>
    </li>
  );
}

/** Greyed out, with no rank and no bar: it does not count for the muscle. */
function OutOfWindowLine({
  row,
  reference,
}: {
  row: OutOfWindowExercise;
  reference: string;
}) {
  const s = strings.home;
  return (
    <li class="paused">
      <a class="ex-link" href={exercisePath(row.exercise)}>
        <span class="ex">
          <span>{row.exercise}</span>
          <small>
            {s.outOfWindow(WINDOW_DAYS, shortDate(row.lastSetDate, reference))}
          </small>
        </span>
        <span class="ex-rank">
          <span>{s.unrankedRow}</span>
        </span>
      </a>
    </li>
  );
}

function MuscleCard({
  muscle,
  exercises,
  paused,
  reference,
  emblems,
  ladder,
}: {
  muscle: Extract<RankingRow, { kind: "muscle" }>;
  exercises: readonly RankedExercise[];
  paused: readonly OutOfWindowExercise[];
  reference: string;
  emblems: Emblems;
  ladder: Ladder;
}) {
  const s = strings.home;
  const top = isTop(ladder, muscle.rank);
  return (
    <details
      class="card"
      style={`--rank:${rankColor(emblems.get(muscle.rank))}`}
    >
      <summary>
        <GaugePlate
          rank={muscle.rank}
          emblem={emblems.get(muscle.rank)}
          points={muscle.points}
          top={top}
          size={72}
        />
        <div>
          <h3>{muscle.muscle}</h3>
          <p class="card-rank">{muscle.rank}</p>
          <p class="card-pts">
            {top ? (
              s.topRank
            ) : (
              <>
                <b>{muscle.points}</b>
                {s.outOf}
              </>
            )}
          </p>
        </div>
      </summary>
      <ul>
        {exercises.map((e) => (
          <ExerciseLine row={e} emblems={emblems} ladder={ladder} />
        ))}
        {paused.map((e) => (
          <OutOfWindowLine row={e} reference={reference} />
        ))}
      </ul>
    </details>
  );
}

function Ranking({
  snapshot,
  outOfWindow,
  emblems,
  ladder,
}: {
  snapshot: RankingSnapshot;
  outOfWindow: readonly OutOfWindowExercise[];
  emblems: Emblems;
  ladder: Ladder;
}) {
  const s = strings.home;
  const pick = <K extends RankingRow["kind"]>(kind: K) =>
    snapshot.rows.flatMap((r): Extract<RankingRow, { kind: K }>[] =>
      r.kind === kind ? [r as Extract<RankingRow, { kind: K }>] : [],
    );
  // The ranking lists names in code point order; people read French order.
  const byName = (a: { exercise: string }, b: { exercise: string }) =>
    compareFrench(a.exercise, b.exercise);
  const overall = pick("overall")[0];
  const muscles = pick("muscle").sort((a, b) =>
    compareFrench(a.muscle, b.muscle),
  );
  const exercises = pick("exercise").sort(byName);
  const unranked = pick("unranked_exercise").sort(
    (a, b) => compareFrench(a.muscle, b.muscle) || byName(a, b),
  );
  const unknown = [...snapshot.unknownExercises].sort(compareFrench);
  // In its muscle's card when there is one, otherwise with the unranked exercises.
  // Those a new set would not rank either keep the ranking's reason, in the list.
  const carded = new Set(muscles.map((m) => m.muscle));
  const paused = outOfWindow
    .filter((e) => e.reason === null && carded.has(e.muscle))
    .sort(byName);
  const reference = snapshot.referenceDate;
  const reasons = [
    ...unranked.map((e) => ({ ...e, reason: s.reason(e.reason) })),
    ...outOfWindow
      .filter((e) => !paused.includes(e))
      .map((e) => ({
        ...e,
        reason:
          e.reason === null
            ? s.outOfWindowReason(
                WINDOW_DAYS,
                shortDate(e.lastSetDate, reference),
              )
            : s.reason(e.reason),
      })),
  ].sort((a, b) => compareFrench(a.muscle, b.muscle) || byName(a, b));

  return (
    <>
      {overall === undefined ? (
        <p>{s.noRanked}</p>
      ) : (
        <>
          <Hero
            overall={overall}
            date={frenchDate(snapshot.referenceDate)}
            emblems={emblems}
            ladder={ladder}
            muscles={muscles}
          />
          <RankLadder
            current={overall.rank}
            emblems={emblems}
            ladder={ladder}
          />
        </>
      )}
      {muscles.length > 0 && (
        <section>
          <div class="section-head">
            <h2>{s.muscles}</h2>
            <span class="count">{muscles.length}</span>
          </div>
          <div class="cards">
            {muscles.map((muscle) => (
              <MuscleCard
                muscle={muscle}
                exercises={exercises.filter((e) => e.muscle === muscle.muscle)}
                paused={paused.filter((e) => e.muscle === muscle.muscle)}
                reference={reference}
                emblems={emblems}
                ladder={ladder}
              />
            ))}
          </div>
        </section>
      )}
      <Review unranked={reasons} unknown={unknown} />
    </>
  );
}

/** Exercises left out of the ranking, kept apart and muted after the muscles. */
function Review({
  unranked,
  unknown,
}: {
  unranked: readonly { exercise: string; muscle: string; reason: string }[];
  unknown: readonly string[];
}) {
  const s = strings.home;
  if (unranked.length === 0 && unknown.length === 0) return null;
  return (
    <section class="review">
      <div class="section-head">
        <h2>{s.review}</h2>
      </div>
      {unranked.length > 0 && (
        <details>
          <summary>{s.unranked(unranked.length)}</summary>
          <ul>
            {unranked.map((e) => (
              <li>
                <a href={exercisePath(e.exercise)}>{e.exercise}</a> ({e.muscle})
                : {e.reason}
              </li>
            ))}
          </ul>
        </details>
      )}
      {unknown.length > 0 && (
        <details>
          <summary>{s.unknown(unknown.length)}</summary>
          <p>
            {s.unknownHint.before}
            <code>{s.unknownHint.file}</code>
            {s.unknownHint.after}
          </p>
          <ul>
            {unknown.map((name) => (
              <li>{name}</li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

export function HomePage({ ranking }: { ranking: HomeRanking }) {
  const s = strings.home;
  return (
    <Layout title={`${s.title} · ${strings.appName}`} nav="ranking">
      <h1 class="visually-hidden">{s.title}</h1>
      {ranking.state === "ready" && (
        <Ranking
          snapshot={ranking.snapshot}
          outOfWindow={ranking.outOfWindow}
          emblems={ranking.emblems}
          ladder={ranking.ladder}
        />
      )}
      {ranking.state !== "ready" && <MissingData state={ranking.state} />}
    </Layout>
  );
}
