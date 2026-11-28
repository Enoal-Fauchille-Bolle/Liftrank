import type { PropsWithChildren } from "hono/jsx";
import type { IsoDate } from "../../ranking/index.ts";
import { kgText } from "../bodyweight-form.ts";
import {
  NAME_MAX_LENGTH,
  PERIODS,
  type DateRange,
  type ExportDay,
  type ExportDocument,
  type ExportEvolution,
  type MuscleGroup,
} from "../export.ts";
import { frenchDate } from "../history.ts";
import {
  enteredText,
  measureText,
  PerformanceChart,
  setText,
} from "./exercise.tsx";
import { OVERALL_COPIES } from "./history.tsx";
import { MissingData } from "./missing.tsx";
import { BackLink, FormCard, Layout } from "./layout.tsx";
import { localized, text } from "../language.ts";

export type ExportView =
  | {
      readonly state: "ready";
      /** Every exercise with a working set, under its muscle. */
      readonly groups: readonly MuscleGroup<{ readonly exercise: string }>[];
      /** Whether some sets are taken out of the ranking, which shows their box. */
      readonly marked: boolean;
    }
  | { readonly state: "no-reference" | "no-sets" };

const NAME_ID = "export-name";
const NAME_HINT_ID = "export-name-hint";

/** A box before its text, ticked unless said otherwise. */
function Check({
  name,
  value = "1",
  label,
  checked = true,
}: {
  name: string;
  value?: string;
  label: string;
  checked?: boolean;
}) {
  return (
    <label class="check">
      <input type="checkbox" name={name} value={value} checked={checked} />
      {label}
    </label>
  );
}

/** What the document holds; « Poids de corps » stays unticked, as it is personal. */
function PartsCard({ marked }: { marked: boolean }) {
  const p = text().export.parts;
  return (
    <FormCard order={1}>
      <fieldset class="export-set">
        <legend>{p.legend}</legend>
        <Check name="part" value="bests" label={p.bests} />
        <Check name="part" value="evolution" label={p.evolution} />
        <div class="export-sub">
          <Check name="charts" label={text().export.charts} />
          <Check name="tables" label={text().export.tables} />
        </div>
        <Check name="part" value="sessions" label={p.sessions} />
        {marked && (
          <div class="export-sub">
            <Check
              name="removed"
              label={text().export.removed}
              checked={false}
            />
          </div>
        )}
        <Check name="part" value="records" label={p.records} />
        <Check
          name="part"
          value="bodyweight"
          label={p.bodyweight}
          checked={false}
        />
      </fieldset>
    </FormCard>
  );
}

/** The ready-made periods, then two dates that only « Personnalisé » shows. */
function PeriodCard() {
  const p = text().export.period;
  return (
    <FormCard order={2}>
      <fieldset class="switch export-set export-period">
        <legend>{p.legend}</legend>
        <div>
          {PERIODS.map((period) => (
            <label>
              <input
                type="radio"
                name="period"
                value={period}
                checked={period === "all"}
              />
              <span>{p[period]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {/* Shown by the style sheet once « Personnalisé » is picked. */}
      <div class="export-dates">
        <div>
          <label for="export-from">{p.from}</label>
          <input type="date" id="export-from" name="from" />
        </div>
        <div>
          <label for="export-to">{p.to}</label>
          <input type="date" id="export-to" name="to" />
        </div>
      </div>
    </FormCard>
  );
}

/** One box per muscle, which the script ties to the boxes of its exercises. */
function ExercisesCard({
  groups,
}: {
  groups: readonly MuscleGroup<{ readonly exercise: string }>[];
}) {
  const e = text().export.exercises;
  return (
    <FormCard order={3}>
      <fieldset class="export-set">
        <legend>{e.legend}</legend>
        <p class="hint">{e.hint}</p>
        <ul class="export-muscles">
          {groups.map((group, index) => (
            <li>
              <label class="check">
                <input type="checkbox" checked data-group={String(index)} />
                {group.muscle === "" ? e.other : group.muscle}
              </label>
              <details>
                <summary>{e.count(group.items.length)}</summary>
                {group.items.map((item) => (
                  <label class="check">
                    <input
                      type="checkbox"
                      name="ex"
                      value={item.exercise}
                      checked
                      data-in={String(index)}
                    />
                    {item.exercise}
                  </label>
                ))}
              </details>
            </li>
          ))}
        </ul>
      </fieldset>
    </FormCard>
  );
}

/**
 * The choices of the export, sent to the printable page in its address. The script
 * there sends the exercises left out instead of those kept, which keeps it short.
 */
export function ExportPage({ view }: { view: ExportView }) {
  const s = text().export;
  return (
    <Layout title={`${s.title} · ${text().appName}`} nav="settings">
      <div class="page-top">
        <BackLink href="/settings" label={s.back} history />
        <p class="eyebrow">{s.eyebrow}</p>
      </div>
      <h1>{s.title}</h1>
      {view.state !== "ready" ? (
        <MissingData state={view.state} />
      ) : (
        <form
          method="get"
          action="/export/print"
          class="export-form"
          data-export=""
        >
          {/* The exercises on the right; on a phone, before the name and the button. */}
          <div class="columns">
            <div class="column">
              <PartsCard marked={view.marked} />
              <PeriodCard />
              <FormCard order={4}>
                <label for={NAME_ID}>{s.name.label}</label>
                <p class="hint" id={NAME_HINT_ID}>
                  {s.name.hint}
                </p>
                <input
                  type="text"
                  id={NAME_ID}
                  name="name"
                  maxlength={NAME_MAX_LENGTH}
                  autocomplete="off"
                  aria-describedby={NAME_HINT_ID}
                />
                <button type="submit">{s.submit}</button>
              </FormCard>
            </div>
            <div class="column">
              <ExercisesCard groups={view.groups} />
            </div>
          </div>
          {/* The arrow goes back in history, so the export page keeps its choices. */}
          <script type="module" src="/static/back.js"></script>
          <script type="module" src="/static/export.js"></script>
        </form>
      )}
    </Layout>
  );
}

export type ExportDocumentView =
  | { readonly state: "ready"; readonly doc: ExportDocument }
  | { readonly state: "no-reference" | "no-sets" };

const longDate = localized(
  (locale) =>
    new Intl.DateTimeFormat(locale, {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }),
);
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
const dateText = (date: IsoDate) =>
  longDate().format(new Date(`${date}T00:00:00Z`));
/** "Mardi 17 novembre 2026", as the title of a day page. */
function dayTitle(date: IsoDate): string {
  const text = longDay().format(new Date(`${date}T00:00:00Z`));
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "Du 27 octobre 2026 au 27 novembre 2026", or « Toutes les séances ». */
function periodText({ from, to }: DateRange): string {
  const d = text().export.doc;
  if (from !== undefined && to !== undefined) {
    return d.between(dateText(from), dateText(to));
  }
  if (from !== undefined) return d.since(dateText(from));
  if (to !== undefined) return d.until(dateText(to));
  return d.all;
}

const muscleName = (muscle: string) =>
  muscle === "" ? text().export.exercises.other : muscle;

/** A part of the document, with a line when the period holds nothing for it. */
function Part({
  title,
  empty,
  children,
}: PropsWithChildren<{ title: string; empty: boolean }>) {
  return (
    <section class="export-part">
      <h2>{title}</h2>
      {empty ? <p class="muted">{text().export.doc.empty}</p> : children}
    </section>
  );
}

function Bests({ groups }: { groups: ExportDocument["bests"] & object }) {
  const d = text().export.doc;
  return (
    <Part title={text().export.parts.bests} empty={groups.length === 0}>
      {groups.map((group) => (
        <div class="export-block">
          <h3>{muscleName(group.muscle)}</h3>
          <table class="export-table">
            <thead>
              <tr>
                <th scope="col">{d.exercise}</th>
                <th scope="col">{d.best}</th>
                <th scope="col">{d.date}</th>
              </tr>
            </thead>
            <tbody>
              {group.items.map((best) => (
                <tr>
                  <td>{best.exercise}</td>
                  <td>{measureText(best.measure, best.value)}</td>
                  <td>{frenchDate(best.date)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </Part>
  );
}

/** One exercise: its chart, its table, or both, as ticked. */
function Evolution({
  item,
  charts,
  tables,
  muscle,
}: {
  item: ExportEvolution;
  charts: boolean;
  tables: boolean;
  /** The muscle heading, on its first exercise, so the two print on one page. */
  muscle?: string | undefined;
}) {
  const d = text().export.doc;
  const { exercise, measure, points } = item;
  const first = points[0];
  return (
    <div class="export-evolution">
      <div class="export-keep">
        {muscle !== undefined && <h3>{muscle}</h3>}
        <h4>{exercise}</h4>
        {charts &&
          first !== undefined &&
          (points.length === 1 ? (
            <p class="muted">{d.single(frenchDate(first.date))}</p>
          ) : (
            OVERALL_COPIES.map((copy) => (
              <PerformanceChart
                name={exercise}
                measure={measure}
                points={points}
                copy={copy}
              />
            ))
          ))}
      </div>
      {tables && (
        <table class="export-table">
          <thead>
            <tr>
              <th scope="col">{d.date}</th>
              <th scope="col">{d.performance}</th>
            </tr>
          </thead>
          <tbody>
            {points.map((point) => (
              <tr>
                <td>{frenchDate(point.date)}</td>
                <td>{measureText(measure, point.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function Sessions({ days }: { days: readonly ExportDay[] }) {
  return (
    <Part title={text().export.parts.sessions} empty={days.length === 0}>
      {days.map((day) => (
        <div class="export-block">
          <h3>{dayTitle(day.date)}</h3>
          {day.workouts.map((workout) => (
            <>
              {(day.workouts.length > 1 || workout.time !== undefined) && (
                <p class="eyebrow">{text().sessions.workout(workout.time)}</p>
              )}
              <ul class="export-exercises">
                {workout.exercises.map((exercise) => (
                  <li>
                    <strong>{exercise.exercise}</strong>
                    <ol class="export-sets">
                      {exercise.sets.map((set) => {
                        const entered = enteredText(set);
                        return (
                          <li>
                            {setText(set)}
                            {entered !== undefined && <small> {entered}</small>}
                          </li>
                        );
                      })}
                    </ol>
                  </li>
                ))}
              </ul>
            </>
          ))}
        </div>
      ))}
    </Part>
  );
}

function Records({ days }: { days: ExportDocument["records"] & object }) {
  const d = text().export.doc;
  return (
    <Part title={text().export.parts.records} empty={days.length === 0}>
      {days.map((day) => (
        <div class="export-block">
          <h3>{dayTitle(day.date)}</h3>
          <table class="export-table">
            <thead>
              <tr>
                <th scope="col">{d.exercise}</th>
                <th scope="col">{d.record}</th>
                <th scope="col">{d.previous}</th>
              </tr>
            </thead>
            <tbody>
              {day.records.map((record) => (
                <tr>
                  <td>{record.exercise}</td>
                  <td>{measureText(record.measure, record.value)}</td>
                  <td>
                    {d.previousValue(
                      measureText(record.measure, record.previous),
                      frenchDate(record.previousDate),
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </Part>
  );
}

function Bodyweights({
  weights,
}: {
  weights: ExportDocument["bodyweights"] & object;
}) {
  const d = text().export.doc;
  return (
    <Part title={text().export.parts.bodyweight} empty={weights.length === 0}>
      <table class="export-table">
        <thead>
          <tr>
            <th scope="col">{d.date}</th>
            <th scope="col">{d.weight}</th>
          </tr>
        </thead>
        <tbody>
          {weights.map((w) => (
            <tr>
              <td>{frenchDate(w.date)}</td>
              <td>{d.kg(kgText(w.bodyweight))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Part>
  );
}

/**
 * The document to save as a PDF, parts in a fixed order. Above it, for the screen only,
 * the way back to the choices and the button that opens the print window.
 */
export function ExportDocumentPage({ view }: { view: ExportDocumentView }) {
  const s = text().export;
  const d = s.doc;
  const title =
    view.state === "ready" && view.doc.name !== ""
      ? d.titleWith(view.doc.name)
      : d.title;
  const top = (
    <div class="page-top no-print">
      <BackLink href="/export" label={d.edit} history />
      <p class="eyebrow">{s.title}</p>
    </div>
  );
  if (view.state !== "ready") {
    return (
      <Layout title={`${title} · ${text().appName}`} nav="settings">
        {top}
        <h1>{title}</h1>
        <MissingData state={view.state} />
      </Layout>
    );
  }
  const { doc } = view;
  const parts = [
    doc.bests,
    doc.evolution,
    doc.sessions,
    doc.records,
    doc.bodyweights,
  ];
  return (
    <Layout title={`${title} · ${text().appName}`} nav="settings">
      {top}
      <div class="export-actions no-print">
        <button type="button" data-print="">
          {d.print}
        </button>
        <p class="hint">{d.printHint}</p>
      </div>
      <article class="export-doc">
        <header>
          <h1>{title}</h1>
          <p class="muted">{periodText(doc.range)}</p>
        </header>
        {parts.every((part) => part === undefined) && <p>{d.noParts}</p>}
        {doc.bests !== undefined && <Bests groups={doc.bests} />}
        {doc.evolution !== undefined && (
          <Part title={s.parts.evolution} empty={doc.evolution.length === 0}>
            {doc.evolution.map((group) => (
              <>
                {group.items.map((item, index) => (
                  <Evolution
                    item={item}
                    charts={doc.charts}
                    tables={doc.tables}
                    muscle={index === 0 ? muscleName(group.muscle) : undefined}
                  />
                ))}
              </>
            ))}
          </Part>
        )}
        {doc.sessions !== undefined && <Sessions days={doc.sessions} />}
        {doc.records !== undefined && <Records days={doc.records} />}
        {doc.bodyweights !== undefined && (
          <Bodyweights weights={doc.bodyweights} />
        )}
      </article>
      {/* The arrow goes back in history, so the export page keeps its choices. */}
      <script type="module" src="/static/back.js"></script>
      <script type="module" src="/static/export.js"></script>
    </Layout>
  );
}
