import type { RankEmblem } from "../../reference/types.ts";
import type {
  RankedExercise,
  RankingRow,
  RankingSnapshot,
} from "../../ranking/index.ts";
import { frenchDate } from "../history.ts";
import { strings } from "../strings.ts";
import { Emblem } from "./emblem.tsx";
import { Layout } from "./layout.tsx";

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
      <span>{row.exercise}</span>
      <span class="value">
        <Emblem rank={row.rank} emblem={emblems.get(row.rank)} size={20} />
        {s.rank(row.rank, row.points)} · {numberFormat.format(row.value)}{" "}
        {s.units[row.measure]}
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
        {s.asOf(
          frenchDate(snapshot.referenceDate),
          frenchDate(snapshot.windowStart),
        )}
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
      {snapshot.unknownExercises.length > 0 && (
        <details>
          <summary>{s.unknown(snapshot.unknownExercises.length)}</summary>
          <p class="muted">{s.unknownHint}</p>
          <ul class="lines">
            {snapshot.unknownExercises.map((name) => (
              <li>{name}</li>
            ))}
          </ul>
        </details>
      )}
    </>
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
    <Layout title={`${s.title} · ${strings.appName}`} wide>
      <h1>{strings.appName}</h1>
      <p>{s.welcome(username)}</p>
      {ranking.state === "ready" && (
        <>
          <p>
            <a href="/history">{s.historyLink}</a>
          </p>
          <Ranking snapshot={ranking.snapshot} emblems={ranking.emblems} />
        </>
      )}
      {ranking.state === "no-reference" && <p class="muted">{s.noReference}</p>}
      {ranking.state === "no-sets" && <p class="muted">{s.noSets}</p>}
      <form method="post" action="/logout">
        <button type="submit" class="secondary">
          {s.logout}
        </button>
      </form>
    </Layout>
  );
}
