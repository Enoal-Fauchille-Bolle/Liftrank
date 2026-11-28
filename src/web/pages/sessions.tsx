import type { IsoDate } from "../../ranking/index.ts";
import type { RankEmblem } from "../../reference/types.ts";
import type { Measure } from "../../ranking/index.ts";
import type { Share } from "../history.ts";
import {
  monthGrid,
  monthOf,
  muscleAnchor,
  sessionPath,
  type DayExercise,
  type DayKeep,
  type DayRank,
  type Month,
  type SessionDay,
  type SessionDetail,
} from "../sessions.ts";
import { Emblem, LockedPlate, rankStyle } from "./emblem.tsx";
import {
  exercisePath,
  SessionRankLine,
  SetChip,
  SetSwitch,
} from "./exercise.tsx";
import { BackLink, Layout } from "./layout.tsx";
import { MissingData } from "./missing.tsx";
import { localized, text } from "../language.ts";

/** What the sessions page can show: a month of sessions, or why there are none. */
export type SessionsView =
  | {
      readonly state: "ready";
      readonly month: Month;
      /** Months of the first and the latest session: the arrows stay within them. */
      readonly first: Month;
      readonly last: Month;
      readonly previous: Month;
      readonly next: Month;
      /** The session days of `month`, newest first. */
      readonly days: readonly SessionDay[];
      readonly ladder: readonly string[];
      readonly emblems: ReadonlyMap<string, RankEmblem>;
    }
  | { readonly state: "no-reference" }
  | { readonly state: "no-sets" };

type Emblems = ReadonlyMap<string, RankEmblem>;
type Ready = Extract<SessionsView, { state: "ready" }>;

const monthName = localized(
  (locale) =>
    new Intl.DateTimeFormat(locale, {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }),
);
const dayName = localized(
  (locale) =>
    new Intl.DateTimeFormat(locale, {
      weekday: "short",
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    }),
);

const shortDay = localized(
  (locale) =>
    new Intl.DateTimeFormat(locale, {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    }),
);

/** Whether the day still counts toward the current ranks. */
function Keep({ keep }: { keep: DayKeep | undefined }) {
  if (keep === undefined) return null;
  const s = text().sessions.keep;
  return (
    <p class={`entry-keep ${keep.state}`}>
      {keep.state === "until"
        ? s.until(shortDay().format(new Date(`${keep.deadline}T00:00:00Z`)))
        : s[keep.state]}
    </p>
  );
}

/** "Novembre 2026". */
function monthTitle(month: Month): string {
  const text = monthName().format(new Date(`${month}-01T00:00:00Z`));
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "lun. 17 nov.". */
const dayTitle = (date: IsoDate) =>
  dayName().format(new Date(`${date}T00:00:00Z`));

/** "Bronze 2 · 48 pts", or the rank alone at the top of the scale. */
function rankText(day: SessionDay, ladder: readonly string[]): string {
  const overall = day.overall;
  if (overall === undefined) return text().sessions.unranked;
  return text().home.sideRank(
    overall.rank,
    ladder.at(-1) === overall.rank ? undefined : overall.points,
  );
}

/** ‹ or ›, a plain mark at the first or the last month. */
function MonthLink({
  month,
  label,
  symbol,
  disabled,
}: {
  month: Month;
  label: string;
  symbol: string;
  disabled: boolean;
}) {
  return disabled ? (
    <span class="month-link" aria-hidden="true">
      {symbol}
    </span>
  ) : (
    <a
      class="month-link"
      href={`/sessions?month=${month}`}
      data-swap=""
      aria-label={label}
    >
      {symbol}
    </a>
  );
}

function DayCell({
  date,
  day,
  emblems,
}: {
  date: IsoDate | null;
  day: SessionDay | undefined;
  emblems: Emblems;
}) {
  if (date === null) return <td />;
  const number = String(Number(date.slice(8)));
  if (day === undefined) {
    return (
      <td>
        <span class="cal-num">{number}</span>
      </td>
    );
  }
  const s = text().sessions;
  const overall = day.overall;
  const change =
    overall === undefined
      ? s.noRank
      : overall.change === undefined
        ? ""
        : s.dayChange(overall.change);
  return (
    <td
      class={overall === undefined ? "session unranked" : "session"}
      style={
        overall === undefined ? undefined : rankStyle(emblems.get(overall.rank))
      }
    >
      <a class="cal-link" href={sessionPath(day.date)}>
        <span class="cal-num">{number}</span>
        <span class="cal-change" aria-hidden="true">
          {change}
        </span>
        <span class="visually-hidden">
          {s.dayLabel(
            overall?.rank,
            overall === undefined ? "" : s.change(overall.change, overall.move),
          )}
        </span>
      </a>
    </td>
  );
}

function Calendar({ view }: { view: Ready }) {
  const s = text().sessions;
  const byDate = new Map(view.days.map((d) => [d.date, d]));
  const title = monthTitle(view.month);
  return (
    <section class="card calendar" aria-labelledby="calendar-title">
      <div class="cal-head">
        <MonthLink
          month={view.previous}
          label={s.previous}
          symbol="‹"
          disabled={view.month === view.first}
        />
        <h2 id="calendar-title">{title}</h2>
        <MonthLink
          month={view.next}
          label={s.next}
          symbol="›"
          disabled={view.month === view.last}
        />
      </div>
      <table class="cal">
        <thead>
          <tr>
            {s.weekdays.map(([letter, name]) => (
              <th scope="col">
                <abbr title={name}>{letter}</abbr>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {monthGrid(view.month).map((week) => (
            <tr>
              {week.map((date) => (
                <DayCell
                  date={date}
                  day={date === null ? undefined : byDate.get(date)}
                  emblems={view.emblems}
                />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

/** One session day of the list: rank after it, change, what was done. */
function Entry({
  day,
  ladder,
  emblems,
}: {
  day: SessionDay;
  ladder: readonly string[];
  emblems: Emblems;
}) {
  const s = text().sessions;
  const overall = day.overall;
  const when =
    day.workouts > 1
      ? s.workouts(day.workouts, day.times)
      : (day.times[0] ?? "");
  const facts = [rankText(day, ladder)];
  if (day.records > 0) facts.push(s.records(day.records));
  const trend =
    overall?.change === undefined || overall.change === 0
      ? "same"
      : overall.change > 0
        ? "up"
        : "down";
  return (
    <li
      class="session-entry"
      style={
        overall === undefined ? undefined : rankStyle(emblems.get(overall.rank))
      }
    >
      <div class="entry-plate">
        {overall === undefined ? (
          <LockedPlate size={44} />
        ) : (
          <Emblem
            rank={overall.rank}
            emblem={emblems.get(overall.rank)}
            size={44}
          />
        )}
      </div>
      <div class="entry-body">
        <p class="entry-head">
          <a class="entry-date" href={sessionPath(day.date)}>
            {dayTitle(day.date)}
            {when !== "" && <span class="entry-time"> · {when}</span>}
          </a>
          {overall !== undefined && (
            <span class={`entry-change ${trend}`}>
              {s.change(overall.change, overall.move)}
            </span>
          )}
        </p>
        <p class="entry-rank">{facts.join(" · ")}</p>
        <p class="entry-count">
          {`${s.exercises(day.exercises)} · ${s.sets(day.sets)}`}
        </p>
        <Keep keep={day.keep} />
        {day.muscles.length > 0 && (
          <ul class="entry-muscles">
            {day.muscles.map((m) => (
              <li>{m}</li>
            ))}
          </ul>
        )}
      </div>
    </li>
  );
}

export function SessionsPage({ view }: { view: SessionsView }) {
  const s = text().sessions;
  return (
    <Layout title={`${s.title} · ${text().appName}`} nav="sessions">
      <h1>{s.title}</h1>
      {view.state !== "ready" && <MissingData state={view.state} />}
      {view.state === "ready" && (
        <>
          <Calendar view={view} />
          {view.days.length === 0 ? (
            <p class="hint">{s.empty}</p>
          ) : (
            <ol class="session-list">
              {view.days.map((day) => (
                <Entry day={day} ladder={view.ladder} emblems={view.emblems} />
              ))}
            </ol>
          )}
          {/* Changes the month in place instead of reloading the page. */}
          <script type="module" src="/static/swap.js"></script>
        </>
      )}
    </Layout>
  );
}

/** What the page of one session day shows. */
export type SessionDayView =
  | {
      readonly state: "ready";
      readonly detail: SessionDetail;
      /** Exercises of the catalog, with their measure: the others get no link. */
      readonly measures: ReadonlyMap<string, Measure | null>;
      readonly ladder: readonly string[];
      readonly emblems: ReadonlyMap<string, RankEmblem>;
      /** The edit mode: switches on the sets and workouts that can be ranked. */
      readonly edit: boolean;
    }
  | { readonly state: "no-reference" }
  | { readonly state: "no-sets" };

const longDay = localized(
  (locale) =>
    new Intl.DateTimeFormat(locale, {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }),
);

/** "Mardi 17 novembre 2026". */
function longTitle(date: IsoDate): string {
  const text = longDay().format(new Date(`${date}T00:00:00Z`));
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const numberFormat = localized(
  (locale) =>
    new Intl.NumberFormat(locale, {
      maximumFractionDigits: 1,
    }),
);

/** "93,3 kg", "17 rép.", "1 min 15 s". */
function valueText(measure: Measure, value: number): string {
  const home = text().home;
  switch (measure) {
    case "1rm":
      return `${numberFormat().format(value)} ${home.units["1rm"]}`;
    case "reps":
      return `${numberFormat().format(value)} ${home.units.reps}`;
    case "time":
      return home.duration(value);
  }
}

/** "+25 pts" or "−4 pts", coloured like a gain or a loss, then what they count for. */
function ShareValue({ points, of }: { points: number; of?: string }) {
  const tip = text().history.tip;
  const gain =
    points > 0
      ? tip.gain.replace("{n}", String(points))
      : tip.loss.replace("{n}", String(-points));
  return (
    <span class={points > 0 ? "delta up" : "delta down"}>
      {of === undefined ? gain : `${gain} ${of}`}
    </span>
  );
}

/**
 * A rank and its change, or « Non classé », followed by the rank it would have with every
 * set when the marks take it away.
 */
function RankAndChange({
  rank,
  would,
  ladder,
}: {
  rank: DayRank | undefined;
  would?: DayRank | undefined;
  ladder: readonly string[];
}) {
  const s = text().sessions;
  if (rank === undefined && would !== undefined) {
    return (
      <span class="muted">
        {text().marks.unrankedIfCounted(
          would.rank,
          ladder.at(-1) === would.rank ? undefined : would.points,
        )}
      </span>
    );
  }
  if (rank === undefined) return <span class="muted">{s.unranked}</span>;
  const trend =
    rank.change === undefined || rank.change === 0
      ? "same"
      : rank.change > 0
        ? "up"
        : "down";
  return (
    <>
      <span>
        {text().home.sideRank(
          rank.rank,
          ladder.at(-1) === rank.rank ? undefined : rank.points,
        )}
      </span>
      <span class={`entry-change ${trend}`}>
        {s.change(rank.change, rank.move)}
      </span>
    </>
  );
}

function ExerciseItem({
  item,
  view,
}: {
  item: DayExercise;
  view: Extract<SessionDayView, { state: "ready" }>;
}) {
  const tip = text().history.tip;
  const known = view.measures.has(item.exercise);
  const measure = view.measures.get(item.exercise) ?? null;
  const best = item.rank?.kind === "ranked" ? item.rank.best : -1;
  const record = item.record;
  return (
    <li
      style={
        item.rank?.kind === "ranked"
          ? rankStyle(view.emblems.get(item.rank.rank))
          : undefined
      }
    >
      <div class="session-head">
        {known ? (
          <a class="day-exercise" href={exercisePath(item.exercise)}>
            {item.exercise}
          </a>
        ) : (
          <span class="day-exercise">{item.exercise}</span>
        )}
        {(item.share ?? item.muscleShare)?.cause === "new" && (
          <span class="muted">{tip.fresh}</span>
        )}
        {(item.share !== undefined || item.muscleShare !== undefined) && (
          <span class="day-shares">
            {item.share !== undefined && (
              <ShareValue
                points={item.share.points}
                of={text().sessions.shareOverall}
              />
            )}
            {item.share !== undefined &&
              item.muscleShare !== undefined &&
              " · "}
            {item.muscleShare !== undefined && (
              <ShareValue
                points={item.muscleShare.points}
                of={text().sessions.shareMuscle}
              />
            )}
          </span>
        )}
      </div>
      {item.label !== undefined && <p class="mark-label">{item.label}</p>}
      {item.first &&
        (item.rank === undefined ? (
          // An unknown exercise, or one the ranking cannot measure.
          <p class="session-rank unranked">
            <LockedPlate size={22} />
            {known ? text().sessions.unranked : text().sessions.unknownExercise}
          </p>
        ) : (
          <SessionRankLine
            rank={item.rank}
            ladder={view.ladder}
            emblems={view.emblems}
          />
        ))}
      {record !== undefined && measure !== null && (
        <p class="day-record">
          {text().sessions.record(
            valueText(measure, record.value),
            valueText(measure, record.previous),
          )}
        </p>
      )}
      <ul class="set-list">
        {item.sets.map((set, i) =>
          view.edit && set.edit !== undefined ? (
            <SetSwitch
              set={set}
              id={set.edit.id}
              followOn={set.edit.followOn}
            />
          ) : (
            <SetChip
              set={set}
              best={i === best}
              shown={{ workout: true, exercise: true }}
              ladder={view.ladder}
              emblems={view.emblems}
            />
          ),
        )}
      </ul>
    </li>
  );
}

/** The workouts of the day, each with its exercises; with their switches in edit mode. */
function Workouts({
  view,
  several,
}: {
  view: Extract<SessionDayView, { state: "ready" }>;
  several: boolean;
}) {
  const s = text().sessions;
  return (
    <>
      {view.detail.workouts.map((workout) => {
        // A workout gets a switch only when one of its sets can be ranked.
        const switchable =
          view.edit &&
          workout.exercises.some((e) => e.sets.some((set) => set.edit));
        return (
          <div data-workout={workout.startedAt}>
            {/* A workout taken out always gets its heading, which says so. */}
            {(several || workout.out || switchable) && (
              <h3>
                {s.workout(workout.time)}
                {workout.out && (
                  <span class="muted">
                    {" · "}
                    {text().marks.unrankedWorkout}
                  </span>
                )}
              </h3>
            )}
            {switchable && (
              <label class="check">
                <input type="hidden" name="workout" value={workout.startedAt} />
                <input
                  type="checkbox"
                  name="workout-on"
                  value={workout.startedAt}
                  checked={!workout.out}
                />
                {s.edit.workout}
              </label>
            )}
            {workout.out && !switchable && (
              <p class="mark-label">{text().marks.workoutOut}</p>
            )}
            <ol class="sessions">
              {workout.exercises.map((item) => (
                <ExerciseItem item={item} view={view} />
              ))}
            </ol>
          </div>
        );
      })}
    </>
  );
}

function OtherChange({ share }: { share: Share }) {
  const tip = text().history.tip;
  const why = share.cause === "new" ? tip.fresh : tip.causes[share.cause];
  return (
    <li>
      <span>{`${share.exercise} · ${why}`}</span>
      <ShareValue points={share.points} />
    </li>
  );
}

export function SessionDayPage({ view }: { view: SessionDayView }) {
  const s = text().sessions;
  if (view.state !== "ready") {
    return (
      <Layout title={`${s.title} · ${text().appName}`} nav="sessions">
        <MissingData state={view.state} />
      </Layout>
    );
  }
  const { detail, ladder, emblems } = view;
  const { day } = detail;
  const overall = day.overall;
  const when =
    day.workouts > 1
      ? s.workouts(day.workouts, day.times)
      : (day.times[0] ?? "");
  const facts = [`${s.exercises(day.exercises)} · ${s.sets(day.sets)}`];
  if (day.records > 0) facts.push(s.records(day.records));
  const several = detail.workouts.length > 1;
  return (
    <Layout title={`${longTitle(day.date)} · ${text().appName}`} nav="sessions">
      <div class="page-top">
        <BackLink
          href={`/sessions?month=${monthOf(day.date)}`}
          label={s.back}
          history
        />
        {when !== "" && <p class="eyebrow">{when}</p>}
      </div>
      <h1>{longTitle(day.date)}</h1>
      <section
        class="card day-hero"
        style={
          overall === undefined
            ? undefined
            : rankStyle(emblems.get(overall.rank))
        }
      >
        <div class="entry-plate">
          {overall === undefined ? (
            <LockedPlate size={64} />
          ) : (
            <Emblem
              rank={overall.rank}
              emblem={emblems.get(overall.rank)}
              size={64}
            />
          )}
        </div>
        <div class="entry-body">
          <p class="entry-rank">
            <RankAndChange
              rank={overall}
              would={detail.wouldOverall}
              ladder={ladder}
            />
          </p>
          <p class="entry-count">{facts.join(" · ")}</p>
          <Keep keep={day.keep} />
          {day.muscles.length > 0 && (
            <ul class="entry-muscles">
              {day.muscles.map((m) => (
                <li>{m}</li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {detail.muscles.length > 0 && (
        <section class="day-section">
          <h2>{s.muscles}</h2>
          <ul class="day-muscles">
            {detail.muscles.map(({ muscle, rank, would }) => (
              <li
                id={muscleAnchor(muscle)}
                style={
                  rank === undefined
                    ? undefined
                    : rankStyle(emblems.get(rank.rank))
                }
              >
                {rank === undefined ? (
                  <LockedPlate size={28} />
                ) : (
                  <Emblem
                    rank={rank.rank}
                    emblem={emblems.get(rank.rank)}
                    size={28}
                  />
                )}
                <strong>{muscle}</strong>
                <RankAndChange rank={rank} would={would} ladder={ladder} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section class="day-section">
        <h2>{s.exercisesTitle}</h2>
        {view.edit ? (
          <form method="post" action="/marks" data-marks="" class="day-edit">
            <input type="hidden" name="back" value={sessionPath(day.date)} />
            <p class="muted">{s.edit.hint}</p>
            <Workouts view={view} several={several} />
            <div class="mark-actions">
              <a class="button quiet" href={sessionPath(day.date)} data-swap="">
                {s.edit.cancel}
              </a>
              <button type="submit" class="button">
                {s.edit.save}
              </button>
            </div>
          </form>
        ) : (
          <>
            <p class="day-edit-link">
              {/* Drawn as a button; a link, so it opens in place with swap.js and without it. */}
              <a
                class="button quiet"
                href={`${sessionPath(day.date)}?edit=1`}
                data-swap=""
              >
                {s.edit.start}
              </a>
            </p>
            <Workouts view={view} several={several} />
          </>
        )}
      </section>

      {detail.others.length > 0 && (
        <section class="day-section">
          <h2>{s.others}</h2>
          <ul class="day-others">
            {detail.others.map((share) => (
              <OtherChange share={share} />
            ))}
          </ul>
        </section>
      )}
      <script type="module" src="/static/back.js"></script>
      <script type="module" src="/static/swap.js"></script>
      <script type="module" src="/static/marks.js"></script>
      <script type="module" src="/static/sets.js"></script>
    </Layout>
  );
}
