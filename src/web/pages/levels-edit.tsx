import { pendingRowKey } from "../../db/pending-level.ts";
import { text } from "../language.ts";
import type { LevelProblem, LevelRow, PendingTyped } from "../level-form.ts";
import { numberText } from "../standard-form.ts";
import { ERROR_ID, fieldAria } from "./fields.ts";
import { PERCENTILES_PATH, REFERENCE_CARD } from "./import.tsx";
import { EditTop, FormCard, Layout } from "./layout.tsx";

/** The screen of the new level. */
export const PENDING_LEVEL_PATH = `${PERCENTILES_PATH}/level`;

const strings = () => text().import.edit;

/** How far the new level is: its number and how many rows have it. */
export interface PendingProgress {
  readonly level: number;
  readonly filled: number;
  readonly total: number;
}

/** « Niveau 6 en cours : 30 sur 76 lignes remplies. » with « Remplir le niveau 6 ». */
export function PendingNotice({ progress }: { progress: PendingProgress }) {
  const f = strings().levels;
  return (
    <div class="notice level-pending">
      <p>{f.pendingLine(progress.level, progress.filled, progress.total)}</p>
      <a class="button" href={PENDING_LEVEL_PATH}>
        {f.fillLevel(progress.level)}
      </a>
    </div>
  );
}

function Problem({ problem }: { problem?: LevelProblem | undefined }) {
  return problem === undefined ? null : (
    <p class="error" role="alert" id={ERROR_ID}>
      {problem.message}
    </p>
  );
}

function Refused({ refused }: { refused?: readonly string[] | undefined }) {
  return refused === undefined ? null : (
    <div class="error" role="alert" id={ERROR_ID}>
      <p>{strings().refused}</p>
      <ul>
        {refused.map((r) => (
          <li>{r}</li>
        ))}
      </ul>
    </div>
  );
}

/**
 * « Percentiles des niveaux »: one field per value, « Zéro » then each level, one
 * « Enregistrer »; then « + Ajouter un niveau » and « Supprimer le niveau n », or the
 * progress of the level being added. With no anchors saved (`start`), the form starts
 * from « Zéro » and two empty levels, and « + Ajouter un niveau » adds a field in place.
 */
export function PercentilesPage({
  start,
  typed,
  pending,
  notice,
  problem,
  refused,
}: {
  start: boolean;
  /** The values as typed, « Zéro » first. */
  typed: readonly string[];
  pending?: PendingProgress | undefined;
  notice?: string | undefined;
  problem?: LevelProblem | undefined;
  refused?: readonly string[] | undefined;
}) {
  const s = strings();
  const f = s.levels;
  const levels = start ? 0 : typed.length - 1;
  return (
    <Layout title={`${f.title} · ${text().appName}`} nav="import">
      <EditTop href={`/data#${REFERENCE_CARD}`} label={s.back} />
      <h1>{f.title}</h1>
      {notice !== undefined && (
        <p class="notice" role="status">
          {notice}
        </p>
      )}
      {start && <p class="hint">{f.start}</p>}
      {pending !== undefined && <PendingNotice progress={pending} />}
      <FormCard className="edit-card">
        <Problem problem={problem} />
        <Refused refused={refused} />
        <form method="post" action={PERCENTILES_PATH} class="edit-form">
          <input type="hidden" name="levels" value={String(levels)} />
          <p class="hint" id="anchors-hint">
            {f.hint}
          </p>
          <div id="anchors">
            {typed.map((value, i) => (
              <div>
                <label for={`anchor-${String(i)}`}>
                  {i === 0 ? f.zero : f.level(i)}
                </label>
                <input
                  id={`anchor-${String(i)}`}
                  name="anchor"
                  value={value}
                  inputmode="decimal"
                  required
                  {...fieldAria(
                    problem?.field === `anchor-${String(i)}`,
                    "anchors-hint",
                  )}
                />
              </div>
            ))}
          </div>
          {start && (
            <button
              type="submit"
              class="quiet"
              name="intent"
              value="addLevel"
              formnovalidate
              data-add-field="anchors"
              data-label={f.level(0).replace("0", "#")}
              data-skip="1"
            >
              {f.addLevel}
            </button>
          )}
          <div class="edit-actions">
            <button type="submit" name="intent" value="save" data-busy={s.busy}>
              {s.save}
            </button>
            <a class="button quiet" href={`/data#${REFERENCE_CARD}`}>
              {s.cancel}
            </a>
          </div>
        </form>
      </FormCard>
      {!start && pending === undefined && (
        <div class="edit-actions">
          <a class="button quiet" href={PENDING_LEVEL_PATH}>
            {f.addLevel}
          </a>
          {levels > 2 ? (
            <form
              method="post"
              action={PERCENTILES_PATH}
              class="edit-form"
              data-edit-check
            >
              <input type="hidden" name="levels" value={String(levels)} />
              <button
                type="submit"
                class="danger"
                name="intent"
                value="deleteLevel"
                data-busy={s.busy}
              >
                {f.deleteLevel(levels)}
              </button>
            </form>
          ) : (
            <p class="hint">{f.lastLevels}</p>
          )}
        </div>
      )}
      <script type="module" src="/static/edit.js"></script>
    </Layout>
  );
}

/** The confirmation of the top level's delete. */
export function LevelDeletePage({
  level,
  percentile,
  rows,
  ranks,
}: {
  level: number;
  percentile: number;
  /** Standard and draft rows that lose a value. */
  rows: number;
  /** The ranks of its gap on a level scale. */
  ranks: readonly string[];
}) {
  const s = strings();
  const d = s.levels.removeLevel;
  return (
    <Layout title={`${d.title(level)} · ${text().appName}`} nav="import">
      <EditTop href={PERCENTILES_PATH} label={s.levels.title} />
      <h1>{d.title(level)}</h1>
      <p>{d.intro(level, numberText(percentile), rows)}</p>
      {ranks.length > 0 && <p>{d.ranks(ranks)}</p>}
      <form method="post" action={PERCENTILES_PATH} class="edit-confirm">
        <input type="hidden" name="levels" value={String(level)} />
        <input type="hidden" name="intent" value="deleteLevel" />
        <input type="hidden" name="confirm" value="1" />
        <div class="mark-actions">
          <a class="button quiet" href={PERCENTILES_PATH}>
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
 * The new level: its percentile, one field per standard row grouped by standard, and on
 * a level scale the rank names of its gap. One « Enregistrer » keeps what is filled.
 */
export function PendingLevelPage({
  level,
  saved,
  typed,
  rows,
  ranksNeeded,
  progress,
  notice,
  problem,
  refused,
}: {
  /** The number of the new level. */
  level: number;
  /** Whether it is saved already, which offers « Annuler le niveau n ». */
  saved: boolean;
  typed: PendingTyped;
  rows: readonly LevelRow[];
  ranksNeeded: boolean;
  progress?: PendingProgress | undefined;
  notice?: string | undefined;
  problem?: LevelProblem | undefined;
  refused?: readonly string[] | undefined;
}) {
  const s = strings();
  const f = s.levels;
  const p = f.pending;
  const draftBadge = s.standards.draft;
  // One group per standard, in the order of `rows`.
  const groups: {
    standard: string;
    draft: boolean;
    rows: [LevelRow, number][];
  }[] = [];
  for (const [i, row] of rows.entries()) {
    const last = groups.at(-1);
    if (last?.standard === row.standard && last.draft === row.draft) {
      last.rows.push([row, i]);
    } else {
      groups.push({
        standard: row.standard,
        draft: row.draft,
        rows: [[row, i]],
      });
    }
  }
  const ranks = typed.ranks.length > 0 ? typed.ranks : [""];
  const marked = (field: string, hintId?: string) =>
    fieldAria(problem?.field === field, hintId);
  return (
    <Layout title={`${p.title(level)} · ${text().appName}`} nav="import">
      <EditTop href={PERCENTILES_PATH} label={f.title} />
      <h1>{p.title(level)}</h1>
      {notice !== undefined && (
        <p class="notice" role="status">
          {notice}
        </p>
      )}
      <p class="hint">{p.intro(level)}</p>
      {progress !== undefined && (
        <p class="muted">
          {f.pendingLine(progress.level, progress.filled, progress.total)}
        </p>
      )}
      <FormCard className="edit-card">
        <Problem problem={problem} />
        <Refused refused={refused} />
        <form method="post" action={PENDING_LEVEL_PATH} class="edit-form">
          <input type="hidden" name="levels" value={String(level - 1)} />
          {/* Enter in a field saves: the first submit button of a form is its default. */}
          <button
            type="submit"
            name="intent"
            value="save"
            class="visually-hidden"
            tabindex={-1}
            aria-hidden="true"
          >
            {s.save}
          </button>
          <label for="pending-percentile">{p.percentile(level)}</label>
          <input
            id="pending-percentile"
            name="percentile"
            value={typed.percentile}
            inputmode="decimal"
            required
            {...marked("percentile")}
          />
          <h2>{p.rowsTitle}</h2>
          <p class="hint" id="pending-rows-hint">
            {p.rowsHint(level)}
          </p>
          {rows.length === 0 && <p class="muted">{p.noRows}</p>}
          {groups.map((group) => (
            <div class="level-group">
              <h3>
                {group.standard}
                {group.draft && (
                  <>
                    {" "}
                    <span class="badge new">{draftBadge}</span>
                  </>
                )}
              </h3>
              {group.rows.map(([row, i]) => {
                const key = pendingRowKey(row);
                const id = `pending-row-${String(i)}`;
                return (
                  <div class="level-row">
                    <label for={id}>
                      {`${numberText(row.bodyweight)} kg`}
                      <span class="muted">
                        {p.previous(level, numberText(row.last))}
                      </span>
                    </label>
                    <input type="hidden" name="row" value={key} />
                    <input
                      id={id}
                      name="value"
                      value={typed.values.get(key) ?? ""}
                      inputmode="decimal"
                      {...marked(`row-${String(i)}`, "pending-rows-hint")}
                    />
                  </div>
                );
              })}
            </div>
          ))}
          {ranksNeeded && (
            <>
              <h2>{p.ranksTitle(level)}</h2>
              <p class="hint" id="pending-ranks-hint">
                {p.ranksHint}
              </p>
              <div id="pending-ranks">
                {ranks.map((name, i) => (
                  <div>
                    <label for={`pending-rank-${String(i)}`}>
                      {p.rank(i + 1)}
                    </label>
                    <input
                      id={`pending-rank-${String(i)}`}
                      name="rank"
                      value={name}
                      {...marked(`rank-${String(i)}`, "pending-ranks-hint")}
                    />
                  </div>
                ))}
              </div>
              <button
                type="submit"
                class="quiet"
                name="intent"
                value="addRank"
                formnovalidate
                data-add-field="pending-ranks"
                data-label={p.rank(0).replace("0", "#")}
              >
                {p.addRank}
              </button>
            </>
          )}
          <div class="edit-actions">
            <button type="submit" name="intent" value="save" data-busy={s.busy}>
              {s.save}
            </button>
            <a class="button quiet" href={PERCENTILES_PATH}>
              {s.cancel}
            </a>
          </div>
        </form>
      </FormCard>
      {saved && (
        <form
          method="post"
          action={PENDING_LEVEL_PATH}
          class="edit-form edit-actions"
          data-edit-check
        >
          <input type="hidden" name="levels" value={String(level - 1)} />
          <button
            type="submit"
            class="danger"
            name="intent"
            value="cancel"
            data-busy={s.busy}
          >
            {p.cancel(level)}
          </button>
        </form>
      )}
      <script type="module" src="/static/edit.js"></script>
    </Layout>
  );
}

/** The confirmation of « Annuler le niveau n ». */
export function PendingCancelPage({
  level,
  filled,
}: {
  level: number;
  filled: number;
}) {
  const s = strings();
  const d = s.levels.cancelLevel;
  return (
    <Layout title={`${d.title(level)} · ${text().appName}`} nav="import">
      <EditTop href={PENDING_LEVEL_PATH} label={s.levels.title} />
      <h1>{d.title(level)}</h1>
      <p>{d.intro(level, filled)}</p>
      <form method="post" action={PENDING_LEVEL_PATH} class="edit-confirm">
        <input type="hidden" name="levels" value={String(level - 1)} />
        <input type="hidden" name="intent" value="cancel" />
        <input type="hidden" name="confirm" value="1" />
        <div class="mark-actions">
          <a class="button quiet" href={PENDING_LEVEL_PATH}>
            {s.cancel}
          </a>
          <button type="submit" class="danger" data-busy={s.busy}>
            {d.title(level)}
          </button>
        </div>
      </form>
    </Layout>
  );
}
