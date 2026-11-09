import type { RankEmblem } from "../../reference/types.ts";
import {
  WINDOW_DAYS,
  type RankedExercise,
  type RankingRow,
  type RankingSnapshot,
} from "../../ranking/index.ts";
import { frenchDate } from "../history.ts";
import { strings } from "../strings.ts";
import { Emblem, GaugePlate, LockedPlate, rankColor } from "./emblem.tsx";
import { exercisePath } from "./exercise.tsx";
import { Layout } from "./layout.tsx";
import { MissingData } from "./missing.tsx";

/** What the home page can show: a ranking, or why there is none. */
export type HomeRanking =
  | {
      readonly state: "ready";
      readonly snapshot: RankingSnapshot;
      readonly emblems: ReadonlyMap<string, RankEmblem>;
      /** Rank names from the lowest to the highest. */
      readonly ladder: readonly string[];
    }
  | { readonly state: "no-reference" }
  | { readonly state: "no-sets" };

const numberFormat = new Intl.NumberFormat("fr-FR", {
  maximumFractionDigits: 1,
});

type Emblems = ReadonlyMap<string, RankEmblem>;
type Ladder = readonly string[];

/** The top rank has no points: its gauges are drawn full. */
const isTop = (ladder: Ladder, rank: string) => ladder.at(-1) === rank;

/** Ten slanted segments that fill with the points earned in the rank. */
function Segments({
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

function Hero({
  overall,
  date,
  emblems,
  ladder,
}: {
  overall: Extract<RankingRow, { kind: "overall" }>;
  date: string;
  emblems: Emblems;
  ladder: Ladder;
}) {
  const s = strings.home;
  const index = ladder.indexOf(overall.rank);
  const previous = index > 0 ? ladder[index - 1] : undefined;
  const next = index >= 0 ? ladder[index + 1] : undefined;
  const top = isTop(ladder, overall.rank);
  const emblem = emblems.get(overall.rank);
  const toNext =
    next === undefined ? undefined : s.toNext(100 - overall.points, next);
  return (
    <section class="hero">
      <div class="knurl" aria-hidden="true"></div>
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
        {(previous !== undefined || next !== undefined) && (
          <div class="neighbours">
            {previous !== undefined && (
              <div class="neighbour past">
                <Emblem
                  rank={previous}
                  emblem={emblems.get(previous)}
                  size={44}
                />
                <span>
                  <small>{s.previous}</small>
                  {previous}
                </span>
              </div>
            )}
            {next !== undefined && (
              <div class="neighbour next">
                <LockedPlate size={44} />
                <span>
                  <small>{s.next}</small>
                  {next}
                </span>
              </div>
            )}
          </div>
        )}
      </div>
      <p class="as-of">{s.asOf(date, WINDOW_DAYS)}</p>
    </section>
  );
}

/** Every rank of the scale: reached ones in colour, the others locked. */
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
    <section class="ladder">
      <div class="section-head">
        <h2>{s.ladder}</h2>
        <span class="count">{s.unlocked(reached + 1, ladder.length)}</span>
      </div>
      <ol>
        {ladder.map((rank, i) => {
          const state =
            i < reached ? "done" : i === reached ? "current" : "locked";
          return (
            <li class={state}>
              {state === "current" && <span class="you">{s.you}</span>}
              {state === "locked" ? (
                <LockedPlate size={52} />
              ) : (
                <Emblem rank={rank} emblem={emblems.get(rank)} size={52} />
              )}
              <span>{rank}</span>
            </li>
          );
        })}
      </ol>
    </section>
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

function MuscleCard({
  muscle,
  exercises,
  emblems,
  ladder,
}: {
  muscle: Extract<RankingRow, { kind: "muscle" }>;
  exercises: readonly RankedExercise[];
  emblems: Emblems;
  ladder: Ladder;
}) {
  const s = strings.home;
  const top = isTop(ladder, muscle.rank);
  return (
    <details class="card">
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
      </ul>
    </details>
  );
}

function Ranking({
  snapshot,
  emblems,
  ladder,
}: {
  snapshot: RankingSnapshot;
  emblems: Emblems;
  ladder: Ladder;
}) {
  const s = strings.home;
  const pick = <K extends RankingRow["kind"]>(kind: K) =>
    snapshot.rows.flatMap((r): Extract<RankingRow, { kind: K }>[] =>
      r.kind === kind ? [r as Extract<RankingRow, { kind: K }>] : [],
    );
  const overall = pick("overall")[0];
  const muscles = pick("muscle");
  const exercises = pick("exercise");
  const unranked = pick("unranked_exercise");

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
                emblems={emblems}
                ladder={ladder}
              />
            ))}
          </div>
        </section>
      )}
      <Review unranked={unranked} unknown={snapshot.unknownExercises} />
    </>
  );
}

/** Exercises left out of the ranking, kept apart and muted after the muscles. */
function Review({
  unranked,
  unknown,
}: {
  unranked: readonly Extract<RankingRow, { kind: "unranked_exercise" }>[];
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
                : {s.reason(e.reason)}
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

export function HomePage({
  username,
  ranking,
}: {
  username: string;
  ranking: HomeRanking;
}) {
  const s = strings.home;
  return (
    <Layout title={`${s.title} · ${strings.appName}`} nav="ranking">
      <h1 class="visually-hidden">{s.title}</h1>
      <p class="welcome">{s.welcome(username)}</p>
      {ranking.state === "ready" && (
        <Ranking
          snapshot={ranking.snapshot}
          emblems={ranking.emblems}
          ladder={ranking.ladder}
        />
      )}
      {ranking.state !== "ready" && <MissingData state={ranking.state} />}
    </Layout>
  );
}
