import type { Child } from "hono/jsx";
import type { UnlinkedName } from "../../db/exercise-names.ts";
import type { Marks } from "../../db/marks.ts";
import type { RankEmblem } from "../../reference/types.ts";
import {
  WINDOW_DAYS,
  type RankedExercise,
  type RankingRow,
  type RankingSnapshot,
} from "../../ranking/index.ts";
import { cardExercises, ofMuscle } from "../card-exercises.ts";
import { compareFrench } from "../collate.ts";
import type { OutOfWindowExercise } from "../current-ranks.ts";
import { frenchDate } from "../history.ts";
import { exerciseLabel, muscleLabel, type Retired } from "../marks.ts";
import {
  Emblem,
  GaugePlate,
  LockedPlate,
  rankColor,
  rankStyle,
} from "./emblem.tsx";
import { exerciseNameLinkPath } from "./exercise-names-edit.tsx";
import { exercisePath } from "./exercise.tsx";
import { EXERCISE_NAMES_PATH } from "./import.tsx";
import { Layout } from "./layout.tsx";
import { MissingData } from "./missing.tsx";
import { localized, text } from "../language.ts";

/** What the home page can show: a ranking, or why there is none. */
export type HomeRanking =
  | {
      readonly state: "ready";
      readonly snapshot: RankingSnapshot;
      /** What the marks take out, with the ranks it would have with every set. */
      readonly retired: Retired;
      readonly marks: Marks;
      /** Exercises with no set in the window, listed only to link to their page. */
      readonly outOfWindow: readonly OutOfWindowExercise[];
      readonly emblems: ReadonlyMap<string, RankEmblem>;
      /** Rank names from the lowest to the highest. */
      readonly ladder: readonly string[];
      /** Exercises whose standard is still a draft. */
      readonly incomplete?: ReadonlySet<string>;
      /** The source of each unknown name, for its "Link" button. */
      readonly unlinked?: readonly UnlinkedName[];
    }
  | { readonly state: "no-reference" }
  | { readonly state: "no-sets" };

const numberFormat = localized(
  (locale) =>
    new Intl.NumberFormat(locale, {
      maximumFractionDigits: 1,
    }),
);

const dayMonth = localized(
  (locale) =>
    new Intl.DateTimeFormat(locale, {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    }),
);
const dayMonthYear = localized(
  (locale) =>
    new Intl.DateTimeFormat(locale, {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    }),
);

/** "18 oct.", with the year when it differs from the reference date's. */
export function shortDate(iso: string, reference: string): string {
  const format =
    iso.slice(0, 4) === reference.slice(0, 4) ? dayMonth : dayMonthYear;
  return format().format(new Date(`${iso}T00:00:00Z`));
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
  const s = text().home;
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
  const s = text().home;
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
  const s = text().home;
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
  const s = text().home;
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
  const s = text().home;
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
              : `${numberFormat().format(row.value)} ${s.units[row.measure]}`}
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
  const s = text().home;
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
          <LockedPlate size={22} />
          <span>{s.unrankedRow}</span>
        </span>
      </a>
    </li>
  );
}

/** Taken out by a mark: muted, with the rank it would have with every set. */
function RetiredLine({
  row,
  label,
  ladder,
}: {
  row: RankedExercise;
  label: string;
  ladder: Ladder;
}) {
  return (
    <li class="paused retired">
      <a class="ex-link" href={exercisePath(row.exercise)}>
        <span class="ex">
          <span>{row.exercise}</span>
          <small>
            {text().marks.ifCounted(
              row.rank,
              isTop(ladder, row.rank) ? undefined : row.points,
            )}
          </small>
          <small>{label}</small>
        </span>
        <span class="ex-rank">
          <LockedPlate size={22} />
          <span>{text().marks.unranked}</span>
        </span>
      </a>
    </li>
  );
}

/** Left out of the ranking: the padlock, "Unranked" and the reason. */
function ReasonLine({
  exercise,
  reason,
}: {
  exercise: string;
  reason: string;
}) {
  return (
    <li class="paused">
      <a class="ex-link" href={exercisePath(exercise)}>
        <span class="ex">
          <span>{exercise}</span>
          <small>{reason}</small>
        </span>
        <span class="ex-rank">
          <LockedPlate size={22} />
          <span>{text().home.unrankedRow}</span>
        </span>
      </a>
    </li>
  );
}

/**
 * Every exercise of the page, each drawn as in its card, all hidden: the search script
 * shows those whose name matches what is typed. Without the script the field stays hidden.
 */
function ExerciseSearch({ lines }: { lines: readonly Child[] }) {
  const s = text().home.search;
  if (lines.length === 0) return null;
  return (
    <div
      class="ex-search"
      role="search"
      hidden
      data-search
      data-one={s.one}
      data-many={s.many}
      data-none={s.none}
    >
      <label for="ex-search" class="visually-hidden">
        {s.label}
      </label>
      <div class="ex-search-field">
        <svg
          viewBox="0 0 24 24"
          width="20"
          height="20"
          fill="none"
          stroke="currentColor"
          stroke-width="2.5"
          stroke-linecap="round"
          aria-hidden="true"
        >
          <circle cx="10.5" cy="10.5" r="6.5" />
          <path d="m15.5 15.5 5 5" />
        </svg>
        <input
          id="ex-search"
          type="search"
          placeholder={s.placeholder}
          autocomplete="off"
          spellcheck={false}
          enterkeyhint="search"
          aria-controls="ex-search-results"
        />
        <button
          type="button"
          class="ex-search-clear"
          aria-label={s.clear}
          hidden
        >
          <svg
            viewBox="0 0 24 24"
            width="16"
            height="16"
            fill="none"
            stroke="currentColor"
            stroke-width="3"
            stroke-linecap="round"
            aria-hidden="true"
          >
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      </div>
      <p class="ex-search-status" role="status"></p>
      <ul id="ex-search-results" class="ex-search-results" hidden>
        {lines}
      </ul>
    </div>
  );
}

/** A muscle taken out: the padlock, "Unranked" and the rank it would have. */
function RetiredMuscleCard({
  muscle,
  label,
  exercises,
  marks,
  ladder,
}: {
  muscle: MuscleRow;
  label: string;
  exercises: readonly RankedExercise[];
  marks: Marks;
  ladder: Ladder;
}) {
  const m = text().marks;
  return (
    <details class="card retired">
      <summary>
        <LockedPlate size={72} />
        <div>
          <h3>{muscle.muscle}</h3>
          <p class="card-rank">{m.unranked}</p>
          <p class="card-pts">
            {m.ifCounted(
              muscle.rank,
              isTop(ladder, muscle.rank) ? undefined : muscle.points,
            )}
          </p>
          <p class="card-why">{label}</p>
        </div>
      </summary>
      <ul>
        {exercises.map((e) => (
          <RetiredLine
            row={e}
            label={exerciseLabel(e.exercise, e.muscle, marks)}
            ladder={ladder}
          />
        ))}
      </ul>
    </details>
  );
}

function MuscleCard({
  muscle,
  exercises,
  retired,
  marks,
  paused,
  reference,
  emblems,
  ladder,
}: {
  muscle: Extract<RankingRow, { kind: "muscle" }>;
  exercises: readonly RankedExercise[];
  retired: readonly RankedExercise[];
  marks: Marks;
  paused: readonly OutOfWindowExercise[];
  reference: string;
  emblems: Emblems;
  ladder: Ladder;
}) {
  const s = text().home;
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
        {retired.map((e) => (
          <RetiredLine
            row={e}
            label={exerciseLabel(e.exercise, e.muscle, marks)}
            ladder={ladder}
          />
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
  retired,
  marks,
  outOfWindow: allOutOfWindow,
  emblems,
  ladder,
  incomplete = new Set(),
  unlinked = [],
}: {
  snapshot: RankingSnapshot;
  retired: Retired;
  marks: Marks;
  outOfWindow: readonly OutOfWindowExercise[];
  emblems: Emblems;
  ladder: Ladder;
  incomplete?: ReadonlySet<string> | undefined;
  unlinked?: readonly UnlinkedName[] | undefined;
}) {
  const s = text().home;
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
  const lists = cardExercises(snapshot, retired, allOutOfWindow);
  const exercises = lists.ranked;
  const retiredExercises = lists.retired;
  const removed = new Set(retiredExercises.map((e) => e.exercise));
  const retiredMuscles = [...retired.muscles].sort((a, b) =>
    compareFrench(a.muscle, b.muscle),
  );
  const outOfWindow = allOutOfWindow.filter((e) => !removed.has(e.exercise));
  const unranked = pick("unranked_exercise")
    .filter((e) => !removed.has(e.exercise))
    .sort((a, b) => compareFrench(a.muscle, b.muscle) || byName(a, b));
  const unknown = [...snapshot.unknownExercises].sort(compareFrench);
  // In its muscle's card when there is one, otherwise with the unranked exercises.
  // Those a new set would not rank either keep the ranking's reason, in the list.
  const cards = [
    ...muscles.map((m) => ({ row: m, retired: false })),
    ...retiredMuscles.map((m) => ({ row: m, retired: true })),
  ].sort((a, b) => compareFrench(a.row.muscle, b.row.muscle));
  const paused = lists.paused;
  const reference = snapshot.referenceDate;
  const reasons = [
    ...unranked.map((e) => ({
      ...e,
      reason: s.reason(e.reason, incomplete.has(e.exercise)),
    })),
    ...retiredExercises.map((e) => ({ ...e, reason: text().marks.removed })),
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
            : s.reason(e.reason, incomplete.has(e.exercise)),
      })),
  ].sort((a, b) => compareFrench(a.muscle, b.muscle) || byName(a, b));
  // Each exercise once, drawn as the page draws it elsewhere, in French order.
  const found = new Map<string, Child>();
  const add = (exercise: string, line: Child) => {
    if (!found.has(exercise)) found.set(exercise, line);
  };
  for (const e of retiredExercises) {
    add(
      e.exercise,
      <RetiredLine
        row={e}
        label={exerciseLabel(e.exercise, e.muscle, marks)}
        ladder={ladder}
      />,
    );
  }
  for (const e of exercises) {
    add(e.exercise, <ExerciseLine row={e} emblems={emblems} ladder={ladder} />);
  }
  for (const e of paused) {
    add(e.exercise, <OutOfWindowLine row={e} reference={reference} />);
  }
  for (const e of reasons) {
    add(e.exercise, <ReasonLine exercise={e.exercise} reason={e.reason} />);
  }
  const searchLines = [...found]
    .sort(([a], [b]) => compareFrench(a, b))
    .map(([, line]) => line);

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
      <ExerciseSearch lines={searchLines} />
      {cards.length > 0 && (
        <section>
          <div class="section-head">
            <h2>{s.muscles}</h2>
            <span class="count">{cards.length}</span>
          </div>
          <div class="cards">
            {cards.map(({ row: muscle, retired: out }) => {
              const own = ofMuscle(lists, muscle.muscle);
              return out ? (
                <RetiredMuscleCard
                  muscle={muscle}
                  label={muscleLabel(muscle.muscle, marks)}
                  exercises={own.retired}
                  marks={marks}
                  ladder={ladder}
                />
              ) : (
                <MuscleCard
                  muscle={muscle}
                  exercises={own.ranked}
                  retired={own.retired}
                  marks={marks}
                  paused={own.paused}
                  reference={reference}
                  emblems={emblems}
                  ladder={ladder}
                />
              );
            })}
          </div>
        </section>
      )}
      <Review unranked={reasons} unknown={unknown} unlinked={unlinked} />
    </>
  );
}

/** Exercises left out of the ranking, kept apart and muted after the muscles. */
function Review({
  unranked,
  unknown,
  unlinked,
}: {
  unranked: readonly { exercise: string; muscle: string; reason: string }[];
  unknown: readonly string[];
  unlinked: readonly UnlinkedName[];
}) {
  const s = text().home;
  const link = text().import.edit.names.link;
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
            <a href={EXERCISE_NAMES_PATH}>{s.unknownHint.link}</a>
            {s.unknownHint.after}
          </p>
          <ul class="unknown-list">
            {unknown.map((name) => {
              // A name two sources write gets one button per source.
              const sources = unlinked.filter((u) => u.name === name);
              return (
                <li>
                  <span>{name}</span>
                  {sources.map((u) => (
                    <a class="button small" href={exerciseNameLinkPath(u)}>
                      {sources.length > 1 ? `${link} · ${u.source}` : link}
                    </a>
                  ))}
                </li>
              );
            })}
          </ul>
        </details>
      )}
    </section>
  );
}

export function HomePage({ ranking }: { ranking: HomeRanking }) {
  const s = text().home;
  return (
    <Layout title={`${s.title} · ${text().appName}`} nav="ranking">
      <h1 class="visually-hidden">{s.title}</h1>
      {ranking.state === "ready" && (
        <Ranking
          snapshot={ranking.snapshot}
          retired={ranking.retired}
          marks={ranking.marks}
          outOfWindow={ranking.outOfWindow}
          emblems={ranking.emblems}
          ladder={ranking.ladder}
          incomplete={ranking.incomplete}
          unlinked={ranking.unlinked}
        />
      )}
      {ranking.state !== "ready" && <MissingData state={ranking.state} />}
      {ranking.state === "ready" && (
        <script type="module" src="/static/search.js"></script>
      )}
    </Layout>
  );
}
