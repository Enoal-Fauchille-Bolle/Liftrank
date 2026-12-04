import type { Exercise } from "../../ranking/index.ts";
import { isUsed, type ExerciseUsers } from "../../db/exercise-users.ts";
import { compareFrench } from "../collate.ts";
import {
  NEW_MUSCLE,
  type ExerciseProblem,
  type ExerciseTyped,
} from "../exercise-form.ts";
import { text } from "../language.ts";
import { ERROR_ID, fieldAria } from "./fields.ts";
import { EXERCISES_PATH, REFERENCE_CARD } from "./import.tsx";
import { exerciseNameEditPath } from "./exercise-names-edit.tsx";
import { loadRuleEditPath } from "./load-rules-edit.tsx";
import { EditTop, FormCard, Layout } from "./layout.tsx";

export const exerciseEditPath = (name: string) =>
  `${EXERCISES_PATH}/edit?name=${encodeURIComponent(name)}`;

const strings = () => text().import.edit;

const measureText = (measure: Exercise["measure"]) =>
  strings().exercises.measures[measure ?? "cardio"];

/** « Chest · 1RM · bench-press »: a row of the list. */
function summary(e: Exercise) {
  return [e.muscle, measureText(e.measure), e.standard]
    .filter((part) => part !== "")
    .join(" · ");
}

/** The exercises in alphabetical order, each opening its form. */
export function ExercisesPage({
  exercises,
  notice,
}: {
  exercises: readonly Exercise[];
  notice?: string | undefined;
}) {
  const s = strings();
  const sorted = [...exercises].sort((a, b) => compareFrench(a.name, b.name));
  return (
    <Layout title={`${s.exercises.title} · ${text().appName}`} nav="import">
      <EditTop href={`/data#${REFERENCE_CARD}`} label={s.back} />
      <div class="edit-head">
        <h1>{s.exercises.title}</h1>
        <a class="button" href={`${EXERCISES_PATH}/new`}>
          {s.add}
        </a>
      </div>
      {notice !== undefined && (
        <p class="notice" role="status">
          {notice}
        </p>
      )}
      {sorted.length === 0 ? (
        <p class="hint">{s.exercises.empty}</p>
      ) : (
        <ul class="edit-list">
          {sorted.map((e) => (
            <li>
              <a href={exerciseEditPath(e.name)}>
                <strong>{e.name}</strong>
                <span class="muted">{summary(e)}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </Layout>
  );
}

/** What uses an exercise, each with a link where it can be changed. */
function Users({ name, users }: { name: string; users: ExerciseUsers }) {
  const u = strings().exercises.users;
  const sets =
    users.mappedSets + users.directSets.reduce((n, d) => n + d.count, 0);
  const exercisePage = `/exercise/${encodeURIComponent(name)}`;
  return (
    <ul class="edit-users">
      {users.names.map((n) => (
        <li>
          {u.names} :{" "}
          <a href={exerciseNameEditPath(n)}>
            {n.source} · {n.name}
          </a>
        </li>
      ))}
      {users.loadRules.map((r) => (
        <li>
          {u.loadRules} :{" "}
          <a href={loadRuleEditPath(r.at)}>{u.rule(r.from, r.until)}</a>
        </li>
      ))}
      {users.marked && (
        <li>
          <a href={exercisePage}>{u.marked}</a>
        </li>
      )}
      {sets > 0 && (
        <li>
          <a href={exercisePage}>{u.sets(sets)}</a>
        </li>
      )}
    </ul>
  );
}

/**
 * The form of one exercise, a new one when `typed.original` is empty: one field per line,
 * then « Enregistrer », « Annuler » and, for a saved one, « Supprimer ».
 */
export function ExerciseFormPage({
  typed,
  muscles,
  standards,
  drafts = [],
  users,
  problem,
  refused,
  inUse = false,
}: {
  typed: ExerciseTyped;
  /** The muscles of the catalog, offered in the list. */
  muscles: readonly string[];
  /** The keys of the saved standards. */
  standards: readonly string[];
  /** The keys of the draft standards, offered with a mark. */
  drafts?: readonly string[];
  /** For a saved exercise. */
  users?: ExerciseUsers | undefined;
  problem?: ExerciseProblem | undefined;
  /** Problems of the checks between files, which no field explains. */
  refused?: readonly string[] | undefined;
  /** A delete refused because something uses the exercise. */
  inUse?: boolean;
}) {
  const s = strings();
  const f = s.exercises;
  const isNew = typed.original === "";
  const title = isNew ? f.newTitle : typed.original;
  const marked = (field: ExerciseProblem["field"]) =>
    fieldAria(problem?.field === field);
  const muscleList = [...new Set([...muscles, typed.muscle])]
    .filter((m) => m !== "" && m !== NEW_MUSCLE)
    .sort(compareFrench);
  const standardList = [...new Set([...standards, ...drafts, typed.standard])]
    .filter((k) => k !== "")
    .sort(compareFrench);
  const pickNew = typed.muscle === NEW_MUSCLE;
  return (
    <Layout title={`${title} · ${text().appName}`} nav="import">
      <EditTop href={EXERCISES_PATH} label={f.title} />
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
        {inUse && users !== undefined && (
          <div class="error" role="alert" id={ERROR_ID}>
            <p>{f.inUse}</p>
            <Users name={typed.original} users={users} />
          </div>
        )}
        <form
          method="post"
          action={EXERCISES_PATH}
          class="edit-form"
          data-edit-check
        >
          <input type="hidden" name="original" value={typed.original} />
          <label for="exercise-name">{f.name}</label>
          <input
            id="exercise-name"
            name="name"
            value={typed.name}
            required
            {...marked("name")}
          />
          <label for="exercise-muscle">{f.muscle}</label>
          <select
            id="exercise-muscle"
            name="muscle"
            required
            {...marked("muscle")}
          >
            {isNew && typed.muscle === "" && (
              <option value="" selected>
                —
              </option>
            )}
            {muscleList.map((m) => (
              <option value={m} selected={m === typed.muscle}>
                {m}
              </option>
            ))}
            <option value={NEW_MUSCLE} selected={pickNew}>
              {f.newMuscleOption}
            </option>
          </select>
          {/* Shown by the style while « + Nouveau muscle » is picked. */}
          <div class="new-muscle">
            <label for="exercise-new-muscle">{f.newMuscle}</label>
            <input
              id="exercise-new-muscle"
              name="newMuscle"
              value={typed.newMuscle}
              {...marked("muscle")}
            />
          </div>
          <label for="exercise-standard">{f.standard}</label>
          <select
            id="exercise-standard"
            name="standard"
            {...marked("standard")}
          >
            <option value="" selected={typed.standard === ""}>
              {f.noStandard}
            </option>
            {standardList.map((k) => (
              <option value={k} selected={k === typed.standard}>
                {standards.includes(k) || !drafts.includes(k)
                  ? k
                  : f.standardDraft(k)}
              </option>
            ))}
          </select>
          <label for="exercise-measure">{f.measure}</label>
          <select id="exercise-measure" name="measure" {...marked("measure")}>
            {(["1rm", "reps", "time", ""] as const).map((m) => (
              <option value={m} selected={m === typed.measure}>
                {f.measures[m === "" ? "cardio" : m]}
              </option>
            ))}
          </select>
          <label for="exercise-mapping">{f.mapping}</label>
          <select id="exercise-mapping" name="mapping" {...marked("mapping")}>
            {(
              ["exact", "close", "to_verify", "to_confirm", "none"] as const
            ).map((m) => (
              <option value={m} selected={m === typed.mapping}>
                {f.mappings[m]}
              </option>
            ))}
          </select>
          {users !== undefined && (
            <section class="edit-used">
              <h2>{s.usedBy}</h2>
              {isUsed(users) ? (
                <Users name={typed.original} users={users} />
              ) : (
                <p class="muted">{s.unused}</p>
              )}
            </section>
          )}
          <div class="edit-actions">
            <button type="submit" name="intent" value="save" data-busy={s.busy}>
              {s.save}
            </button>
            <a class="button quiet" href={EXERCISES_PATH}>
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
 * The confirmation of a rename: what moves to the new name, then the same fields sent
 * again with `confirm`, or « Annuler » back to the form. With the script, the form page
 * shows its title, text and form in a window instead.
 */
export function ExerciseRenamePage({
  typed,
  to,
  users,
}: {
  typed: ExerciseTyped;
  to: string;
  users: ExerciseUsers;
}) {
  const s = strings();
  const r = s.exercises.rename;
  const u = s.exercises.users;
  const from = typed.original;
  return (
    <Layout title={`${r.title} · ${text().appName}`} nav="import">
      <EditTop href={exerciseEditPath(from)} label={from} />
      <h1>{r.title}</h1>
      <p>{r.intro(from, to)}</p>
      <ul class="edit-users">
        {users.names.map((n) => (
          <li>
            {u.names} : {n.source} · {n.name}
          </li>
        ))}
        {users.loadRules.map((rule) => (
          <li>
            {u.loadRules} : {u.rule(rule.from, rule.until)}
          </li>
        ))}
        {users.marked && <li>{u.marked}</li>}
        {users.mappedSets > 0 && <li>{u.sets(users.mappedSets)}</li>}
        {users.directSets.map((d) => (
          <li>{r.added(d.source, from, to, u.sets(d.count))}</li>
        ))}
      </ul>
      <form method="post" action={EXERCISES_PATH} class="edit-confirm">
        {Object.entries(typed).map(([name, value]: [string, string]) => (
          <input type="hidden" name={name} value={value} />
        ))}
        <input type="hidden" name="intent" value="save" />
        <input type="hidden" name="confirm" value="1" />
        <div class="mark-actions">
          <a class="button quiet" href={exerciseEditPath(from)}>
            {s.cancel}
          </a>
          <button type="submit" class="button" data-busy={s.busy}>
            {r.confirm}
          </button>
        </div>
      </form>
    </Layout>
  );
}

/**
 * The confirmation of a delete, for an exercise nothing uses: « Annuler » back to the
 * form, « Supprimer » sends the delete again with `confirm`. With the script, the form
 * page shows it in a window instead.
 */
export function ExerciseDeletePage({ name }: { name: string }) {
  const s = strings();
  const d = s.exercises.remove;
  return (
    <Layout title={`${d.title} · ${text().appName}`} nav="import">
      <EditTop href={exerciseEditPath(name)} label={name} />
      <h1>{d.title}</h1>
      <p>{d.intro(name)}</p>
      <form method="post" action={EXERCISES_PATH} class="edit-confirm">
        <input type="hidden" name="original" value={name} />
        <input type="hidden" name="intent" value="delete" />
        <input type="hidden" name="confirm" value="1" />
        <div class="mark-actions">
          <a class="button quiet" href={exerciseEditPath(name)}>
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
