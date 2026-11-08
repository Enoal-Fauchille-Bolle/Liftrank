import type { RankEmblem } from "../../reference/types.ts";
import {
  WINDOW_DAYS,
  type RankedExercise,
  type RankingRow,
  type RankingSnapshot,
} from "../../ranking/index.ts";
import { frenchDate } from "../history.ts";
import { strings } from "../strings.ts";
import { Emblem } from "./emblem.tsx";
import { Layout } from "./layout.tsx";
import { MissingData } from "./missing.tsx";

/** What the home page can show: a ranking, or why there is none. */
export type HomeRanking =
  | {
      readonly state: "ready";
      readonly snapshot: RankingSnapshot;
      readonly emblems: ReadonlyMap<string, RankEmblem>;
    }
  | { readonly state: "no-reference" }
  | { readonly state: "no-sets" };

const numberFormat = new Intl.NumberFormat("fr-FR", {
  maximumFractionDigits: 1,
});

type Emblems = ReadonlyMap<string, RankEmblem>;

function ExerciseLine({
  row,
  emblems,
}: {
  row: RankedExercise;
  emblems: Emblems;
}) {
  const s = strings.home;
  return (
    <li>
      <span class="name">
        {row.exercise}
        <span class="detail">
          {row.measure === "time"
            ? s.duration(row.value)
            : `${numberFormat.format(row.value)} ${s.units[row.measure]}`}
        </span>
      </span>
      <span class="value">
        <Emblem rank={row.rank} emblem={emblems.get(row.rank)} size={20} />
        {s.rank(row.rank, row.points)}
      </span>
    </li>
  );
}

function Ranking({
  snapshot,
  emblems,
}: {
  snapshot: RankingSnapshot;
  emblems: Emblems;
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
      <p class="muted">
        {s.asOf(frenchDate(snapshot.referenceDate), WINDOW_DAYS)}
      </p>
      {overall === undefined ? (
        <p>{s.noRanked}</p>
      ) : (
        <p class="overall">
          <span>{s.overall}</span>
          <span class="value">
            <Emblem
              rank={overall.rank}
              emblem={emblems.get(overall.rank)}
              size={40}
            />
            {s.rank(overall.rank, overall.points)}
          </span>
        </p>
      )}
      {muscles.length > 0 && <h2>{s.muscles}</h2>}
      <div class="muscles">
        {muscles.map((muscle) => (
          <details>
            <summary>
              <span>{muscle.muscle}</span>
              <span class="value">
                <Emblem
                  rank={muscle.rank}
                  emblem={emblems.get(muscle.rank)}
                  size={24}
                />
                {s.rank(muscle.rank, muscle.points)}
              </span>
            </summary>
            <ul class="lines">
              {exercises
                .filter((e) => e.muscle === muscle.muscle)
                .map((e) => (
                  <ExerciseLine row={e} emblems={emblems} />
                ))}
            </ul>
          </details>
        ))}
      </div>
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
      <h2>{s.review}</h2>
      {unranked.length > 0 && (
        <details>
          <summary>{s.unranked(unranked.length)}</summary>
          <ul class="lines">
            {unranked.map((e) => (
              <li>
                <span>
                  {e.exercise} <span class="muted">({e.muscle})</span>
                </span>
                <span class="muted">{s.reason(e.reason)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
      {unknown.length > 0 && (
        <details>
          <summary>{s.unknown(unknown.length)}</summary>
          <p class="muted">
            {s.unknownHint.before}
            <code>{s.unknownHint.file}</code>
            {s.unknownHint.after}
          </p>
          <ul class="lines">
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
    <Layout title={`${s.title} · ${strings.appName}`} wide nav="ranking">
      <h1>{s.title}</h1>
      <p>{s.welcome(username)}</p>
      {ranking.state === "ready" && (
        <Ranking snapshot={ranking.snapshot} emblems={ranking.emblems} />
      )}
      {ranking.state !== "ready" && <MissingData state={ranking.state} />}
    </Layout>
  );
}
