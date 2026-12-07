import type { StandardRow } from "../../ranking/index.ts";
import { compareFrench } from "../collate.ts";
import { text } from "../language.ts";
import {
  numberText,
  type StandardKeyTyped,
  type StandardProblem,
  type StandardRowTyped,
} from "../standard-form.ts";
import { exerciseEditPath } from "./exercises-edit.tsx";
import { ERROR_ID, fieldAria } from "./fields.ts";
import { PERCENTILES_PATH, REFERENCE_CARD, STANDARDS_PATH } from "./import.tsx";
import { EditTop, FormCard, Layout } from "./layout.tsx";
import { PendingNotice, type PendingProgress } from "./levels-edit.tsx";

// A draft can share its name with a standard a file brought later, so the addresses
// and forms of a draft carry `draft=1`.
const target = (key: string, draft: boolean) =>
  `key=${encodeURIComponent(key)}${draft ? "&draft=1" : ""}`;

/** The screen of one standard or draft. */
export const standardPath = (key: string, draft: boolean) =>
  `${STANDARDS_PATH}/standard?${target(key, draft)}`;
/** The form of one row; `bodyweight` as `String(bodyweight)`. */
export const standardRowPath = (
  key: string,
  draft: boolean,
  bodyweight: string,
) =>
  `${STANDARDS_PATH}/row?${target(key, draft)}&bodyweight=${encodeURIComponent(bodyweight)}`;
export const newStandardRowPath = (key: string, draft: boolean) =>
  `${STANDARDS_PATH}/row/new?${target(key, draft)}`;
export const standardRenamePath = (key: string, draft: boolean) =>
  `${STANDARDS_PATH}/rename?${target(key, draft)}`;

/** The hidden field telling a draft's forms apart. */
const DraftField = ({ draft }: { draft: boolean }) =>
  draft ? <input type="hidden" name="draft" value="1" /> : null;

const strings = () => text().import.edit;

/** The errors above a form: a field's problem, the checks' refusals, or the users. */
function Problems({
  problem,
  refused,
  inUse,
}: {
  problem?: StandardProblem | undefined;
  refused?: readonly string[] | undefined;
  inUse?: readonly string[] | undefined;
}) {
  const s = strings();
  return (
    <>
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
      {inUse !== undefined && (
        <div class="error" role="alert" id={ERROR_ID}>
          <p>{s.standards.inUse}</p>
          <Users exercises={inUse} />
        </div>
      )}
    </>
  );
}

/** The exercises using a standard, each linked to its form. */
function Users({ exercises }: { exercises: readonly string[] }) {
  const f = strings().standards;
  return (
    <ul class="edit-users">
      {[...exercises].sort(compareFrench).map((name) => (
        <li>
          {f.exercise} : <a href={exerciseEditPath(name)}>{name}</a>
        </li>
      ))}
    </ul>
  );
}

/**
 * The standards and drafts in alphabetical order, each opening its screen, with its
 * number of rows and of exercises using it.
 */
export function StandardsPage({
  standards,
  drafts,
  users,
  pending,
  notice,
}: {
  standards: ReadonlyMap<string, readonly StandardRow[]>;
  drafts: ReadonlyMap<string, readonly StandardRow[]>;
  /** How many exercises use each name. */
  users: (key: string) => number;
  /** A level being added, which every row needs. */
  pending?: PendingProgress | undefined;
  notice?: string | undefined;
}) {
  const s = strings();
  const f = s.standards;
  const all = [
    ...[...standards].map(([key, rows]) => ({ key, rows, draft: false })),
    ...[...drafts].map(([key, rows]) => ({ key, rows, draft: true })),
  ].sort((a, b) => compareFrench(a.key, b.key));
  return (
    <Layout title={`${f.title} · ${text().appName}`} nav="import">
      <EditTop href={`/data#${REFERENCE_CARD}`} label={s.back} />
      <div class="edit-head">
        <h1>{f.title}</h1>
        <a class="button" href={`${STANDARDS_PATH}/new`}>
          {s.add}
        </a>
      </div>
      {notice !== undefined && (
        <p class="notice" role="status">
          {notice}
        </p>
      )}
      {pending !== undefined && <PendingNotice progress={pending} />}
      {all.length === 0 ? (
        <p class="hint">{f.empty}</p>
      ) : (
        <ul class="edit-list">
          {all.map(({ key, rows, draft }) => {
            const n = users(key);
            return (
              <li>
                <a href={standardPath(key, draft)}>
                  <strong>{key}</strong>
                  <span class="muted">
                    {draft && `${f.draft} · `}
                    {f.rows(rows.length)}
                    {n > 0 && ` · ${f.exercises(n)}`}
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </Layout>
  );
}

/**
 * One standard: « Renommer », the exercises using it, its rows as short lines with
 * « + Ajouter un poids », then « Supprimer le standard ».
 */
export function StandardPage({
  standard,
  rows,
  draft,
  users,
  notice,
  problem,
  refused,
  inUse = false,
}: {
  standard: string;
  rows: readonly StandardRow[];
  draft: boolean;
  /** The exercises using it. */
  users: readonly string[];
  notice?: string | undefined;
  problem?: StandardProblem | undefined;
  refused?: readonly string[] | undefined;
  /** A delete refused because exercises use it. */
  inUse?: boolean;
}) {
  const s = strings();
  const f = s.standards;
  return (
    <Layout title={`${standard} · ${text().appName}`} nav="import">
      <EditTop href={STANDARDS_PATH} label={f.title} />
      <div class="edit-head">
        <h1>{standard}</h1>
        <a class="button quiet" href={standardRenamePath(standard, draft)}>
          {f.rename}
        </a>
      </div>
      {notice !== undefined && (
        <p class="notice" role="status">
          {notice}
        </p>
      )}
      <Problems
        problem={problem}
        refused={refused}
        inUse={inUse ? users : undefined}
      />
      {draft && (
        <p class="hint">
          <span class="badge new">{f.draft}</span> {f.draftHint}
        </p>
      )}
      <section class="edit-used">
        <h2>{s.usedBy}</h2>
        {users.length > 0 ? (
          <Users exercises={users} />
        ) : (
          <p class="muted">{s.unused}</p>
        )}
      </section>
      <section class="edit-used">
        <div class="edit-head">
          <h2>{f.rowsTitle}</h2>
          <a class="button" href={newStandardRowPath(standard, draft)}>
            {f.addRow}
          </a>
        </div>
        {rows.length === 0 ? (
          <p class="muted">{f.noRows}</p>
        ) : (
          <ul class="edit-list">
            {rows.map((r) => (
              <li>
                <a
                  href={standardRowPath(standard, draft, String(r.bodyweight))}
                >
                  <strong>{`${numberText(r.bodyweight)} kg`}</strong>
                  <span class="muted">
                    {r.thresholds.map(numberText).join(" · ")}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
      <form
        method="post"
        action={STANDARDS_PATH}
        class="edit-form edit-actions"
        data-edit-check
      >
        <input type="hidden" name="original" value={standard} />
        <DraftField draft={draft} />
        <button
          type="submit"
          class="danger"
          name="intent"
          value="delete"
          data-busy={s.busy}
        >
          {f.deleteStandard}
        </button>
      </form>
      <script type="module" src="/static/edit.js"></script>
    </Layout>
  );
}

/** The name form: a new standard when `typed.original` is empty, else a rename. */
export function StandardKeyFormPage({
  typed,
  draft = false,
  problem,
  refused,
}: {
  typed: StandardKeyTyped;
  /** Whether the standard renamed is a draft. */
  draft?: boolean;
  problem?: StandardProblem | undefined;
  refused?: readonly string[] | undefined;
}) {
  const s = strings();
  const f = s.standards;
  const isNew = typed.original === "";
  const title = isNew ? f.newTitle : f.renameForm.title(typed.original);
  const back = isNew ? STANDARDS_PATH : standardPath(typed.original, draft);
  return (
    <Layout title={`${title} · ${text().appName}`} nav="import">
      <EditTop href={back} label={isNew ? f.title : typed.original} />
      <h1>{title}</h1>
      <FormCard className="edit-card">
        <Problems problem={problem} refused={refused} />
        <form
          method="post"
          action={STANDARDS_PATH}
          class="edit-form"
          data-edit-check
        >
          <input type="hidden" name="original" value={typed.original} />
          <DraftField draft={draft} />
          <label for="standard-key">{f.key}</label>
          <input
            id="standard-key"
            name="key"
            value={typed.key}
            required
            {...fieldAria(problem?.field === "key", "standard-key-hint")}
          />
          <p class="hint" id="standard-key-hint">
            {f.keyHint}
          </p>
          {isNew && <p class="hint">{f.draftHint}</p>}
          <div class="edit-actions">
            <button type="submit" name="intent" value="save" data-busy={s.busy}>
              {s.save}
            </button>
            <a class="button quiet" href={back}>
              {s.cancel}
            </a>
          </div>
        </form>
      </FormCard>
      <script type="module" src="/static/edit.js"></script>
    </Layout>
  );
}

/**
 * The confirmation of a rename used by exercises: the exercises that move, then the
 * same fields sent again with `confirm`.
 */
export function StandardRenamePage({
  typed,
  draft,
  to,
  users,
}: {
  typed: StandardKeyTyped;
  draft: boolean;
  to: string;
  users: readonly string[];
}) {
  const s = strings();
  const r = s.standards.renameForm;
  const from = typed.original;
  const back = standardRenamePath(from, draft);
  return (
    <Layout title={`${r.confirmTitle} · ${text().appName}`} nav="import">
      <EditTop href={back} label={from} />
      <h1>{r.confirmTitle}</h1>
      <p>{r.intro(from, to)}</p>
      <ul class="edit-users">
        {[...users].sort(compareFrench).map((name) => (
          <li>{name}</li>
        ))}
      </ul>
      <form method="post" action={STANDARDS_PATH} class="edit-confirm">
        <input type="hidden" name="original" value={typed.original} />
        <input type="hidden" name="key" value={typed.key} />
        <DraftField draft={draft} />
        <input type="hidden" name="intent" value="save" />
        <input type="hidden" name="confirm" value="1" />
        <div class="mark-actions">
          <a class="button quiet" href={back}>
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

/** The confirmation of a standard's delete. */
export function StandardDeletePage({
  standard,
  draft,
  rows,
}: {
  standard: string;
  draft: boolean;
  rows: number;
}) {
  const s = strings();
  const d = s.standards.remove;
  const back = standardPath(standard, draft);
  return (
    <Layout title={`${d.title} · ${text().appName}`} nav="import">
      <EditTop href={back} label={standard} />
      <h1>{d.title}</h1>
      <p>{d.intro(standard, rows)}</p>
      <form method="post" action={STANDARDS_PATH} class="edit-confirm">
        <input type="hidden" name="original" value={standard} />
        <DraftField draft={draft} />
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

/**
 * The form of one row: body weight, then one field per level, lowest first; a new row
 * when `typed.original` is empty. Without a known number of levels, a hint instead.
 */
export function StandardRowFormPage({
  typed,
  draft,
  problem,
  refused,
}: {
  typed: StandardRowTyped;
  draft: boolean;
  problem?: StandardProblem | undefined;
  refused?: readonly string[] | undefined;
}) {
  const s = strings();
  const f = s.standards;
  const isNew = typed.original === "";
  const title = isNew
    ? f.newRowTitle(typed.standard)
    : f.rowTitle(typed.standard, numberText(Number(typed.original)));
  const back = standardPath(typed.standard, draft);
  const marked = (field: StandardProblem["field"], hintId?: string) =>
    fieldAria(problem?.field === field, hintId);
  return (
    <Layout title={`${title} · ${text().appName}`} nav="import">
      <EditTop href={back} label={typed.standard} />
      <h1>{title}</h1>
      <FormCard className="edit-card">
        <Problems problem={problem} refused={refused} />
        {typed.levels.length === 0 ? (
          <>
            <p class="hint">{f.noLevels}</p>
            <a class="button" href={PERCENTILES_PATH}>
              {f.fillPercentiles}
            </a>
          </>
        ) : (
          <form
            method="post"
            action={`${STANDARDS_PATH}/row`}
            class="edit-form"
            data-edit-check
          >
            <input type="hidden" name="standard" value={typed.standard} />
            <input type="hidden" name="original" value={typed.original} />
            <DraftField draft={draft} />
            <label for="row-bodyweight">{f.bodyweight}</label>
            <input
              id="row-bodyweight"
              name="bodyweight"
              value={typed.bodyweight}
              inputmode="decimal"
              required
              {...marked("bodyweight")}
            />
            <p class="hint" id="row-levels-hint">
              {f.levelsHint}
            </p>
            {typed.levels.map((value, i) => (
              <>
                <label for={`row-level-${String(i + 1)}`}>
                  {f.level(i + 1)}
                </label>
                <input
                  id={`row-level-${String(i + 1)}`}
                  name="level"
                  value={value}
                  inputmode="decimal"
                  required
                  {...marked(i + 1, "row-levels-hint")}
                />
              </>
            ))}
            <div class="edit-actions">
              <button
                type="submit"
                name="intent"
                value="save"
                data-busy={s.busy}
              >
                {s.save}
              </button>
              <a class="button quiet" href={back}>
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
        )}
      </FormCard>
      <script type="module" src="/static/edit.js"></script>
    </Layout>
  );
}

/** The confirmation of a row's delete. */
export function StandardRowDeletePage({
  standard,
  draft,
  original,
}: {
  standard: string;
  draft: boolean;
  /** `String(bodyweight)`. */
  original: string;
}) {
  const s = strings();
  const d = s.standards.removeRow;
  const bodyweight = numberText(Number(original));
  const back = standardRowPath(standard, draft, original);
  return (
    <Layout title={`${d.title} · ${text().appName}`} nav="import">
      <EditTop href={back} label={standard} />
      <h1>{d.title}</h1>
      <p>{d.intro(standard, bodyweight)}</p>
      <form method="post" action={`${STANDARDS_PATH}/row`} class="edit-confirm">
        <input type="hidden" name="standard" value={standard} />
        <input type="hidden" name="original" value={original} />
        <DraftField draft={draft} />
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
