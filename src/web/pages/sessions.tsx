import type { IsoDate } from "../../ranking/index.ts";
import type { RankEmblem } from "../../reference/types.ts";
import { monthGrid, type Month, type SessionDay } from "../sessions.ts";
import { strings } from "../strings.ts";
import { Emblem, rankStyle } from "./emblem.tsx";
import { Layout } from "./layout.tsx";
import { MissingData } from "./missing.tsx";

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

const monthName = new Intl.DateTimeFormat("fr-FR", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const dayName = new Intl.DateTimeFormat("fr-FR", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

/** "Novembre 2026". */
function monthTitle(month: Month): string {
  const text = monthName.format(new Date(`${month}-01T00:00:00Z`));
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "lun. 17 nov.". */
const dayTitle = (date: IsoDate) =>
  dayName.format(new Date(`${date}T00:00:00Z`));

/** "Bronze 2 · 48 pts", or the rank alone at the top of the scale. */
function rankText(day: SessionDay, ladder: readonly string[]): string {
  const overall = day.overall;
  if (overall === undefined) return strings.sessions.unranked;
  return strings.home.sideRank(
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
  const s = strings.sessions;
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
    </td>
  );
}

function Calendar({ view }: { view: Ready }) {
  const s = strings.sessions;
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
  const s = strings.sessions;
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
        {overall !== undefined && (
          <Emblem
            rank={overall.rank}
            emblem={emblems.get(overall.rank)}
            size={44}
          />
        )}
      </div>
      <div class="entry-body">
        <p class="entry-head">
          <span class="entry-date">
            {dayTitle(day.date)}
            {when !== "" && <span class="entry-time"> · {when}</span>}
          </span>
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
  const s = strings.sessions;
  return (
    <Layout title={`${s.title} · ${strings.appName}`} nav="sessions">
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
        </>
      )}
    </Layout>
  );
}
