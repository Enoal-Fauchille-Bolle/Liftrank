import type { UnlinkedName } from "../../db/exercise-names.ts";
import type { ExerciseName } from "../../reference/types.ts";
import { compareFrench } from "../collate.ts";
import {
  NEW_SOURCE,
  nameLabel,
  type ExerciseNameProblem,
  type ExerciseNameTyped,
} from "../exercise-name-form.ts";
import { text } from "../language.ts";
import { ERROR_ID, fieldAria } from "./fields.ts";
import { EXERCISE_NAMES_PATH, REFERENCE_CARD } from "./import.tsx";
import { EditTop, FormCard, Layout } from "./layout.tsx";

const query = (source: string, name: string) =>
  `source=${encodeURIComponent(source)}&name=${encodeURIComponent(name)}`;

export const exerciseNameEditPath = (n: { source: string; name: string }) =>
  `${EXERCISE_NAMES_PATH}/edit?${query(n.source, n.name)}`;

/** The form of a new row, prefilled with the source and name of unlinked sets. */
export const exerciseNameLinkPath = (n: { source: string; name: string }) =>
  `${EXERCISE_NAMES_PATH}/new?${query(n.source, n.name)}`;

const strings = () => text().import.edit;

const byName = (
  a: { source: string; name: string },
  b: { source: string; name: string },
) => compareFrench(a.name, b.name) || compareFrench(a.source, b.source);

/**
 * The names in alphabetical order, each opening its form, after the names of sessions
 * that lead to no exercise, each with « Associer ».
 */
export function ExerciseNamesPage({
  names,
  unlinked,
  notice,
}: {
  names: readonly ExerciseName[];
  unlinked: readonly UnlinkedName[];
  notice?: string | undefined;
}) {
  const s = strings();
  const f = s.names;
  return (
    <Layout title={`${f.title} · ${text().appName}`} nav="import">
      <EditTop href={`/data#${REFERENCE_CARD}`} label={s.back} />
      <div class="edit-head">
        <h1>{f.title}</h1>
        <a class="button" href={`${EXERCISE_NAMES_PATH}/new`}>
          {s.add}
        </a>
      </div>
      {notice !== undefined && (
        <p class="notice" role="status">
          {notice}
        </p>
      )}
      {unlinked.length > 0 && (
        <section class="edit-unlinked">
          <h2>{f.unlinked}</h2>
          <p class="hint">{f.unlinkedHint}</p>
          <ul class="edit-list">
            {[...unlinked].sort(byName).map((u) => (
              <li>
                <span>
                  <strong>{u.name}</strong>
                  <span class="muted">
                    {u.source} · {f.sets(u.sets)}
                  </span>
                </span>
                <a class="button small" href={exerciseNameLinkPath(u)}>
                  {f.link}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      {names.length === 0 ? (
        <p class="hint">{f.empty}</p>
      ) : (
        <ul class="edit-list">
          {[...names].sort(byName).map((n) => (
            <li>
              <a href={exerciseNameEditPath(n)}>
                <strong>{n.name}</strong>
                <span class="muted">
                  {n.source} → {n.exercise}
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </Layout>
  );
}

/**
 * The form of one name, a new one when `typed.originalName` is empty: source (with
 * « Autre »), name in the app, exercise, then « Enregistrer », « Annuler » and, for a
 * saved one, « Supprimer ».
 */
export function ExerciseNameFormPage({
  typed,
  sources,
  exercises,
  problem,
  refused,
}: {
  typed: ExerciseNameTyped;
  /** The sources of the sets and of the saved names. */
  sources: readonly string[];
  /** The names of the catalog. */
  exercises: readonly string[];
  problem?: ExerciseNameProblem | undefined;
  /** Problems of the checks between files, which no field explains. */
  refused?: readonly string[] | undefined;
}) {
  const s = strings();
  const f = s.names;
  const isNew = typed.originalName === "";
  const title = isNew
    ? f.newTitle
    : nameLabel({ source: typed.originalSource, name: typed.originalName });
  const marked = (field: ExerciseNameProblem["field"]) =>
    fieldAria(problem?.field === field);
  const sourceList = [...new Set([...sources, typed.source])]
    .filter((v) => v !== "" && v !== NEW_SOURCE)
    .sort(compareFrench);
  // Without any source to pick, « Autre » is the only choice.
  const pickNew = typed.source === NEW_SOURCE || sourceList.length === 0;
  const exerciseList = [...exercises].sort(compareFrench);
  return (
    <Layout title={`${title} · ${text().appName}`} nav="import">
      <EditTop href={EXERCISE_NAMES_PATH} label={f.title} />
      <h1>{title}</h1>
      <FormCard className="edit-card">
        {problem !== undefined && (
          <p class="error" role="alert" id={ERROR_ID}>
            {problem.message}
          </p>
        )}
        {refused !== undefined && (
          <div class="error" role="alert" id={ERROR_ID}>
            <p>{s.refused}</p>
            <ul>
              {refused.map((r) => (
                <li>{r}</li>
              ))}
            </ul>
          </div>
        )}
        <form
          method="post"
          action={EXERCISE_NAMES_PATH}
          class="edit-form"
          data-edit-check
        >
          <input
            type="hidden"
            name="originalSource"
            value={typed.originalSource}
          />
          <input type="hidden" name="originalName" value={typed.originalName} />
          <label for="name-source">{f.source}</label>
          <select id="name-source" name="source" required {...marked("source")}>
            {sourceList.map((v) => (
              <option value={v} selected={!pickNew && v === typed.source}>
                {v}
              </option>
            ))}
            <option value={NEW_SOURCE} selected={pickNew}>
              {f.otherSource}
            </option>
          </select>
          {/* Shown by the style while « Autre » is picked. */}
          <div class="edit-new">
            <label for="name-new-source">{f.newSource}</label>
            <input
              id="name-new-source"
              name="newSource"
              value={typed.newSource}
              {...marked("source")}
            />
          </div>
          <label for="name-name">{f.name}</label>
          <input
            id="name-name"
            name="name"
            value={typed.name}
            required
            {...marked("name")}
          />
          <label for="name-exercise">{f.exercise}</label>
          <select
            id="name-exercise"
            name="exercise"
            required
            {...marked("exercise")}
          >
            {!exerciseList.includes(typed.exercise) && (
              <option value="" selected>
                —
              </option>
            )}
            {exerciseList.map((e) => (
              <option value={e} selected={e === typed.exercise}>
                {e}
              </option>
            ))}
          </select>
          <div class="edit-actions">
            <button type="submit" name="intent" value="save" data-busy={s.busy}>
              {s.save}
            </button>
            <a class="button quiet" href={EXERCISE_NAMES_PATH}>
              {s.cancel}
            </a>
            {!isNew && (
              <button
                type="submit"
                class="danger"
                name="intent"
                value="delete"
                data-busy={s.busy}
                formnovalidate
              >
                {s.delete}
              </button>
            )}
          </div>
        </form>
      </FormCard>
      <script type="module" src="/static/edit.js"></script>
    </Layout>
  );
}

/**
 * The confirmation of a delete, saying how many sets lose their exercise. With the
 * script, the form page shows it in a window instead.
 */
export function ExerciseNameDeletePage({
  row,
  sets,
}: {
  row: ExerciseName;
  sets: number;
}) {
  const s = strings();
  const d = s.names.remove;
  const back = exerciseNameEditPath(row);
  return (
    <Layout title={`${d.title} · ${text().appName}`} nav="import">
      <EditTop href={back} label={nameLabel(row)} />
      <h1>{d.title}</h1>
      <p>{d.intro(nameLabel(row))}</p>
      <p>{sets > 0 ? d.sets(sets) : d.noSets}</p>
      <form method="post" action={EXERCISE_NAMES_PATH} class="edit-confirm">
        <input type="hidden" name="originalSource" value={row.source} />
        <input type="hidden" name="originalName" value={row.name} />
        <input type="hidden" name="intent" value="delete" />
        <input type="hidden" name="confirm" value="1" />
        <div class="mark-actions">
          <a class="button quiet" href={back}>
            {s.cancel}
          </a>
          <button type="submit" class="danger" data-busy={s.busy}>
            {s.delete}
          </button>
        </div>
      </form>
    </Layout>
  );
}
