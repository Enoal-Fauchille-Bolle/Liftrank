import type { LoadRule } from "../../ranking/index.ts";
import { compareFrench } from "../collate.ts";
import {
  emptyKgText,
  type EmptyWeightProblem,
  type EmptyWeightTyped,
} from "../empty-weight-form.ts";
import { text } from "../language.ts";
import { ERROR_ID, fieldAria } from "./fields.ts";
import { EMPTY_WEIGHTS_PATH, REFERENCE_CARD } from "./import.tsx";
import { EditTop, FormCard, Layout } from "./layout.tsx";
import { loadRuleEditPath, ruleLabel } from "./load-rules-edit.tsx";

export const emptyWeightEditPath = (equipment: string) =>
  `${EMPTY_WEIGHTS_PATH}/edit?equipment=${encodeURIComponent(equipment)}`;

const strings = () => text().import.edit;

type RuleUser = LoadRule & { readonly at: number };

/** The equipment in alphabetical order, each opening its form. */
export function EmptyWeightsPage({
  weights,
  rules,
  notice,
}: {
  weights: ReadonlyMap<string, number>;
  rules: readonly LoadRule[];
  notice?: string | undefined;
}) {
  const s = strings();
  const f = s.weights;
  const uses = (equipment: string) =>
    rules.filter(
      (r) =>
        r.entry.kind === "add_empty_weight" && r.entry.equipment === equipment,
    ).length;
  return (
    <Layout title={`${f.title} · ${text().appName}`} nav="import">
      <EditTop href={`/data#${REFERENCE_CARD}`} label={s.back} />
      <div class="edit-head">
        <h1>{f.title}</h1>
        <a class="button" href={`${EMPTY_WEIGHTS_PATH}/new`}>
          {s.add}
        </a>
      </div>
      {notice !== undefined && (
        <p class="notice" role="status">
          {notice}
        </p>
      )}
      {weights.size === 0 ? (
        <p class="hint">{f.empty}</p>
      ) : (
        <ul class="edit-list">
          {[...weights]
            .sort(([a], [b]) => compareFrench(a, b))
            .map(([equipment, kg]) => (
              <li>
                <a href={emptyWeightEditPath(equipment)}>
                  <strong>{equipment}</strong>
                  <span class="muted">
                    {f.kg(emptyKgText(kg))}
                    {uses(equipment) > 0 && ` · ${f.rules(uses(equipment))}`}
                  </span>
                </a>
              </li>
            ))}
        </ul>
      )}
    </Layout>
  );
}

/** The load rules using an equipment, each linked to its form. */
function Users({ rules }: { rules: readonly RuleUser[] }) {
  const f = strings().weights;
  return (
    <ul class="edit-users">
      {rules.map((r) => (
        <li>
          {f.rule} : <a href={loadRuleEditPath(r.at)}>{ruleLabel(r)}</a>
        </li>
      ))}
    </ul>
  );
}

/**
 * The form of one equipment, a new one when `typed.original` is empty: name and weight,
 * what uses it, then « Enregistrer », « Annuler » and, for a saved one, « Supprimer ».
 */
export function EmptyWeightFormPage({
  typed,
  users,
  problem,
  refused,
  inUse = false,
}: {
  typed: EmptyWeightTyped;
  /** The load rules using the saved equipment. */
  users: readonly RuleUser[];
  problem?: EmptyWeightProblem | undefined;
  refused?: readonly string[] | undefined;
  /** A delete refused because rules use the equipment. */
  inUse?: boolean;
}) {
  const s = strings();
  const f = s.weights;
  const isNew = typed.original === "";
  const title = isNew ? f.newTitle : typed.original;
  const marked = (field: EmptyWeightProblem["field"]) =>
    fieldAria(problem?.field === field);
  return (
    <Layout title={`${title} · ${text().appName}`} nav="import">
      <EditTop href={EMPTY_WEIGHTS_PATH} label={f.title} />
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
        {inUse && (
          <div class="error" role="alert" id={ERROR_ID}>
            <p>{f.inUse}</p>
            <Users rules={users} />
          </div>
        )}
        <form
          method="post"
          action={EMPTY_WEIGHTS_PATH}
          class="edit-form"
          data-edit-check
        >
          <input type="hidden" name="original" value={typed.original} />
          <label for="weight-equipment">{f.equipment}</label>
          <input
            id="weight-equipment"
            name="equipment"
            value={typed.equipment}
            required
            {...marked("equipment")}
          />
          <label for="weight-kg">{f.weight}</label>
          <input
            id="weight-kg"
            name="weight"
            value={typed.weight}
            inputmode="decimal"
            required
            {...marked("weight")}
          />
          {!isNew && (
            <section class="edit-used">
              <h2>{s.usedBy}</h2>
              {users.length > 0 ? (
                <Users rules={users} />
              ) : (
                <p class="muted">{s.unused}</p>
              )}
            </section>
          )}
          <div class="edit-actions">
            <button type="submit" name="intent" value="save" data-busy={s.busy}>
              {s.save}
            </button>
            <a class="button quiet" href={EMPTY_WEIGHTS_PATH}>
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
 * The confirmation of a rename used by rules: the rules that move, then the same fields
 * sent again with `confirm`. With the script, the form page shows it in a window.
 */
export function EmptyWeightRenamePage({
  typed,
  to,
  users,
}: {
  typed: EmptyWeightTyped;
  to: string;
  users: readonly RuleUser[];
}) {
  const s = strings();
  const r = s.weights.rename;
  const from = typed.original;
  return (
    <Layout title={`${r.title} · ${text().appName}`} nav="import">
      <EditTop href={emptyWeightEditPath(from)} label={from} />
      <h1>{r.title}</h1>
      <p>{r.intro(from, to)}</p>
      <ul class="edit-users">
        {users.map((rule) => (
          <li>{ruleLabel(rule)}</li>
        ))}
      </ul>
      <form method="post" action={EMPTY_WEIGHTS_PATH} class="edit-confirm">
        {Object.entries(typed).map(([name, value]: [string, string]) => (
          <input type="hidden" name={name} value={value} />
        ))}
        <input type="hidden" name="intent" value="save" />
        <input type="hidden" name="confirm" value="1" />
        <div class="mark-actions">
          <a class="button quiet" href={emptyWeightEditPath(from)}>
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

/** The confirmation of a delete. With the script, the form page shows it in a window. */
export function EmptyWeightDeletePage({ equipment }: { equipment: string }) {
  const s = strings();
  const d = s.weights.remove;
  const back = emptyWeightEditPath(equipment);
  return (
    <Layout title={`${d.title} · ${text().appName}`} nav="import">
      <EditTop href={back} label={equipment} />
      <h1>{d.title}</h1>
      <p>{d.intro(equipment)}</p>
      <form method="post" action={EMPTY_WEIGHTS_PATH} class="edit-confirm">
        <input type="hidden" name="original" value={equipment} />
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
