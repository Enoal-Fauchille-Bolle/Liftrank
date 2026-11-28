import type { RankEmblem } from "../../reference/types.ts";
import type {
  IsoDate,
  Measure,
  MuscleRank,
  RankLabel,
} from "../../ranking/index.ts";
import { compareFrench } from "../collate.ts";
import { frenchDate } from "../history.ts";
import type { RankChange, RankedRecord, RankedRecordDay } from "../records.ts";
import { Emblem, LockedPlate, rankColor, rankStyle } from "./emblem.tsx";
import { exercisePath, shortMeasureText } from "./exercise.tsx";
import { Layout } from "./layout.tsx";
import { MissingData } from "./missing.tsx";
import { localized, text } from "../language.ts";

/** Session dates listed; older records stay on the exercise pages. */
export const RECORD_DAYS = 20;

/** `/records` groups by session, `/records?by=muscle` by muscle. */
export type RecordGrouping = "session" | "muscle";

type Emblems = ReadonlyMap<string, RankEmblem>;
type Ladder = readonly string[];

export type RecordsView =
  | {
      readonly state: "ready";
      readonly by: RecordGrouping;
      readonly days: readonly RankedRecordDay[];
      /** Date of the latest session, with or without a record. */
      readonly latest: IsoDate;
      /** Current rank of each muscle, which colours its card. */
      readonly muscles: readonly MuscleRank[];
      readonly emblems: Emblems;
      readonly ladder: Ladder;
    }
  | { readonly state: "no-reference" }
  | { readonly state: "no-sets" };

const numberFormat = localized(
  (locale) =>
    new Intl.NumberFormat(locale, {
      maximumFractionDigits: 1,
    }),
);

/** "+2,5 kg", "+3 rép.", "+15 s". */
function gainText(measure: Measure, gain: number): string {
  const home = text().home;
  switch (measure) {
    case "1rm":
      return `+${numberFormat().format(gain)} ${home.units["1rm"]}`;
    case "reps":
      return `+${numberFormat().format(gain)} ${home.units.reps}`;
    case "time":
      return `+${home.duration(gain)}`;
  }
}

const fill = (text: string, n: number) => text.replace("{n}", String(n));

/** The texts of the session box of the Évolution charts, so both pages read alike. */
function changeText(change: RankChange): string | undefined {
  const tip = text().history.tip;
  switch (change.kind) {
    case "up":
      return fill(tip.rankUp, change.points);
    case "gain":
      return fill(tip.gain, change.points);
    case "new":
      return text().records.newRank;
    case "unranked":
    case "same":
      return undefined;
  }
}

const changePoints = (change: RankChange) =>
  change.kind === "up" || change.kind === "gain" ? change.points : 0;

/** "4 records · +94 pts", the points left out when there are none. */
function summary(records: readonly RankedRecord[]) {
  const total = records.reduce((sum, r) => sum + changePoints(r.change), 0);
  return (
    <>
      {text().records.count(records.length)}
      {total > 0 && (
        <>
          {" · "}
          <span class="delta">{fill(text().history.tip.gain, total)}</span>
        </>
      )}
    </>
  );
}

const position = (ladder: Ladder, label: RankLabel) =>
  ladder.indexOf(label.rank) * 100 + label.points;

/** The highest rank reached by a record of the list, which colours its card. */
function bestRank(
  ladder: Ladder,
  records: readonly RankedRecord[],
): RankLabel | undefined {
  let best: RankLabel | undefined;
  for (const { after } of records) {
    if (after && (!best || position(ladder, after) > position(ladder, best))) {
      best = after;
    }
  }
  return best;
}

/** "Bronze 2 52" as on the home page: the points in grey, none for the last rank. */
function RankText({ label, ladder }: { label: RankLabel; ladder: Ladder }) {
  return (
    <span class="rank-text">
      {label.rank}
      {ladder.at(-1) !== label.rank && (
        <b>
          {label.points}
          <span class="visually-hidden"> {text().home.pointsUnit}</span>
        </b>
      )}
    </span>
  );
}

/** Rank before → rank after, or "Sans rang" for an exercise without a standard. */
function RankMove({
  record,
  emblems,
  ladder,
  plates,
}: {
  record: RankedRecord;
  emblems: Emblems;
  ladder: Ladder;
  plates: boolean;
}) {
  const s = text().records;
  const { before, after } = record;
  if (after === undefined) {
    return (
      <>
        {plates && <LockedPlate size={18} />}
        <span class="muted">{s.noRank}</span>
      </>
    );
  }
  return (
    <>
      <span class="visually-hidden">{s.rankBefore} </span>
      <span class="was">
        {before === undefined ? (
          <>
            {plates && <LockedPlate size={18} />}
            {text().exercise.unranked}
          </>
        ) : (
          <>
            {plates && (
              <Emblem
                rank={before.rank}
                emblem={emblems.get(before.rank)}
                size={18}
              />
            )}
            <RankText label={before} ladder={ladder} />
          </>
        )}
      </span>
      <span class="arrow" aria-hidden="true">
        →
      </span>
      <span class="visually-hidden">{s.rankAfter} </span>
      {plates && (
        <Emblem rank={after.rank} emblem={emblems.get(after.rank)} size={18} />
      )}
      <RankText label={after} ladder={ladder} />
    </>
  );
}

function Delta({ change }: { change: RankChange }) {
  const text = changeText(change);
  return text === undefined ? null : <span class="delta">{text}</span>;
}

/** One record, the same line in both groupings. */
function RecordLine({
  record,
  emblems,
  ladder,
}: {
  record: RankedRecord;
  emblems: Emblems;
  ladder: Ladder;
}) {
  return (
    <li>
      <a class="record-line" href={exercisePath(record.exercise)}>
        <span class="record-date">{frenchDate(record.date).slice(0, 5)}</span>
        <span class="ex">
          <span>{record.exercise}</span>
          <small>{shortMeasureText(record.measure, record.value)}</small>
        </span>
        <span class="gain">
          {gainText(record.measure, record.value - record.previous)}
        </span>
        <span class="rank-move">
          <RankMove record={record} emblems={emblems} ladder={ladder} plates />
          <Delta change={record.change} />
        </span>
      </a>
    </li>
  );
}

/** A tile of the latest session: large emblem, rank change, gain and previous best. */
function RecordTile({
  record,
  emblems,
  ladder,
}: {
  record: RankedRecord;
  emblems: Emblems;
  ladder: Ladder;
}) {
  const emblem = record.after && emblems.get(record.after.rank);
  return (
    <li>
      <a
        class={record.after ? "record-tile ranked" : "record-tile"}
        href={exercisePath(record.exercise)}
        style={record.after && rankStyle(emblem)}
      >
        <span class="panel-plate">
          {record.after ? (
            <Emblem rank={record.after.rank} emblem={emblem} size={52} />
          ) : (
            <LockedPlate size={52} />
          )}
        </span>
        <span class="record-name">{record.exercise}</span>
        <span class="rank-move">
          <RankMove
            record={record}
            emblems={emblems}
            ladder={ladder}
            plates={false}
          />
        </span>
        <span class="tile-delta">
          <Delta change={record.change} />
        </span>
        <span class="tile-perf">
          <span class="gain">
            {gainText(record.measure, record.value - record.previous)}
          </span>{" "}
          {shortMeasureText(record.measure, record.value)}
          <small>
            {text().records.before(
              shortMeasureText(record.measure, record.previous),
              frenchDate(record.previousDate),
            )}
          </small>
        </span>
      </a>
    </li>
  );
}

function BySession({
  days,
  emblems,
  ladder,
}: {
  days: readonly RankedRecordDay[];
  emblems: Emblems;
  ladder: Ladder;
}) {
  const s = text().records;
  const [latest, ...earlier] = days;
  if (latest === undefined) return null;
  const best = bestRank(ladder, latest.records);
  const rest = earlier.flatMap((day) => day.records);
  return (
    <>
      <section
        class={best ? "latest ranked" : "latest"}
        style={best && rankStyle(emblems.get(best.rank))}
      >
        <div class="band"></div>
        <div class="latest-head">
          <p class="eyebrow">{s.latestTitle}</p>
          <h2>{frenchDate(latest.date)}</h2>
          <p class="latest-sum">{summary(latest.records)}</p>
        </div>
        <ul class="record-tiles">
          {latest.records.map((record) => (
            <RecordTile record={record} emblems={emblems} ladder={ladder} />
          ))}
        </ul>
      </section>
      {rest.length > 0 && (
        <>
          <div class="section-head">
            <h2>{s.previous}</h2>
            <span class="count">{rest.length}</span>
          </div>
          <ul class="record-list">
            {rest.map((record) => (
              <RecordLine record={record} emblems={emblems} ladder={ladder} />
            ))}
          </ul>
        </>
      )}
    </>
  );
}

function ByMuscle({
  days,
  muscles,
  emblems,
  ladder,
}: {
  days: readonly RankedRecordDay[];
  muscles: readonly MuscleRank[];
  emblems: Emblems;
  ladder: Ladder;
}) {
  const byMuscle = new Map<string, RankedRecord[]>();
  for (const record of days.flatMap((day) => day.records)) {
    byMuscle.set(record.muscle, [
      ...(byMuscle.get(record.muscle) ?? []),
      record,
    ]);
  }
  // French order, as on the home page; a muscle without a current rank comes last.
  const ranked = new Set(muscles.map((m) => m.muscle));
  const names = [...byMuscle.keys()].sort(
    (a, b) =>
      Number(!ranked.has(a)) - Number(!ranked.has(b)) || compareFrench(a, b),
  );
  return (
    <div class="cards">
      {names.map((name) => {
        const records = byMuscle.get(name) ?? [];
        const muscle = muscles.find((m) => m.muscle === name);
        const emblem = muscle && emblems.get(muscle.rank);
        return (
          <details
            class="card"
            open
            style={muscle && `--rank:${rankColor(emblem)}`}
          >
            <summary>
              {muscle ? (
                <Emblem rank={muscle.rank} emblem={emblem} size={44} />
              ) : (
                <LockedPlate size={44} />
              )}
              <div>
                <h3>{name}</h3>
                <p class="card-pts">{summary(records)}</p>
              </div>
            </summary>
            <ul class="record-list">
              {records.map((record) => (
                <RecordLine record={record} emblems={emblems} ladder={ladder} />
              ))}
            </ul>
          </details>
        );
      })}
    </div>
  );
}

/**
 * The two groupings as links, so each has its own address. The swap script loads them
 * in place, without a reload.
 */
function GroupSwitch({ by }: { by: RecordGrouping }) {
  const s = text().records;
  const options = [
    { value: "session", label: s.bySession, href: "/records" },
    { value: "muscle", label: s.byMuscle, href: "/records?by=muscle" },
  ] as const;
  return (
    <nav class="switch" aria-labelledby="group-by">
      <p id="group-by" class="switch-label">
        {s.groupBy}
      </p>
      <div>
        {options.map((o) => (
          <a
            href={o.href}
            aria-current={o.value === by ? "true" : undefined}
            data-swap=""
          >
            <span>{o.label}</span>
          </a>
        ))}
      </div>
    </nav>
  );
}

export function RecordsPage({ view }: { view: RecordsView }) {
  const s = text().records;
  if (view.state !== "ready") {
    return (
      <Layout title={`${s.title} · ${text().appName}`} nav="records">
        <h1>{s.title}</h1>
        <MissingData state={view.state} />
      </Layout>
    );
  }
  const { by, days, latest, muscles, emblems, ladder } = view;
  const shown = days.slice(0, RECORD_DAYS);
  return (
    <Layout title={`${s.title} · ${text().appName}`} nav="records">
      <h1>{s.title}</h1>
      <p class="muted">{s.intro}</p>
      {days.length === 0 ? (
        <p>{s.none}</p>
      ) : (
        <>
          <GroupSwitch by={by} />
          {days[0]?.date !== latest && (
            <p>{s.latestNone(frenchDate(latest))}</p>
          )}
          {days.length > RECORD_DAYS && (
            <p class="muted">{s.latest(RECORD_DAYS)}</p>
          )}
          {by === "session" ? (
            <BySession days={shown} emblems={emblems} ladder={ladder} />
          ) : (
            <ByMuscle
              days={shown}
              muscles={muscles}
              emblems={emblems}
              ladder={ladder}
            />
          )}
          {/* Switches the grouping in place instead of reloading the page. */}
          <script type="module" src="/static/swap.js"></script>
        </>
      )}
    </Layout>
  );
}
