import type { IsoDate, Measure } from "../../ranking/index.ts";
import { frenchDate } from "../history.ts";
import type { PersonalRecord, RecordDay } from "../records.ts";
import { strings } from "../strings.ts";
import { exercisePath, measureText } from "./exercise.tsx";
import { Layout } from "./layout.tsx";
import { MissingData } from "./missing.tsx";

/** Session dates listed; older records stay on the exercise pages. */
export const RECORD_DAYS = 20;

export type RecordsView =
  | {
      readonly state: "ready";
      readonly days: readonly RecordDay[];
      /** Date of the latest session, with or without a record. */
      readonly latest: IsoDate;
    }
  | { readonly state: "no-reference" }
  | { readonly state: "no-sets" };

const numberFormat = new Intl.NumberFormat("fr-FR", {
  maximumFractionDigits: 1,
});

/** "+2,5 kg", "+3 rép.", "+15 s". */
function gainText(measure: Measure, gain: number): string {
  const home = strings.home;
  switch (measure) {
    case "1rm":
      return `+${numberFormat.format(gain)} ${home.units["1rm"]}`;
    case "reps":
      return `+${numberFormat.format(gain)} ${home.units.reps}`;
    case "time":
      return `+${home.duration(gain)}`;
  }
}

function RecordLine({ record }: { record: PersonalRecord }) {
  return (
    <li>
      <a class="ex-link" href={exercisePath(record.exercise)}>
        <span class="ex">
          <span>{record.exercise}</span>
          <small>
            {measureText(record.measure, record.value)} ·{" "}
            {strings.records.before(
              measureText(record.measure, record.previous),
              frenchDate(record.previousDate),
            )}
          </small>
        </span>
        <span class="gain">
          {gainText(record.measure, record.value - record.previous)}
        </span>
      </a>
    </li>
  );
}

export function RecordsPage({ view }: { view: RecordsView }) {
  const s = strings.records;
  if (view.state !== "ready") {
    return (
      <Layout title={`${s.title} · ${strings.appName}`} nav="records">
        <h1>{s.title}</h1>
        <MissingData state={view.state} />
      </Layout>
    );
  }
  const { days, latest } = view;
  const shown = days.slice(0, RECORD_DAYS);
  return (
    <Layout title={`${s.title} · ${strings.appName}`} nav="records">
      <h1>{s.title}</h1>
      <p class="muted">{s.intro}</p>
      {days.length === 0 ? (
        <p>{s.none}</p>
      ) : (
        <>
          {days[0]?.date !== latest && (
            <p>{s.latestNone(frenchDate(latest))}</p>
          )}
          {days.length > RECORD_DAYS && (
            <p class="muted">{s.latest(RECORD_DAYS)}</p>
          )}
          <ol class="sessions">
            {shown.map((day) => (
              <li>
                <span class="session-date">{frenchDate(day.date)}</span>
                <ul class="records">
                  {day.records.map((record) => (
                    <RecordLine record={record} />
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        </>
      )}
    </Layout>
  );
}
