import type { LoadRule } from "../../ranking/index.ts";
import { LOAD_ENTRY_KINDS } from "../../reference/enums.ts";
import { compareFrench } from "../collate.ts";
import { text } from "../language.ts";
import {
  AT_START,
  NEW_EQUIPMENT,
  ruleKeys,
  type LoadRuleProblem,
  type LoadRuleTyped,
} from "../load-rule-form.ts";
import { ERROR_ID, fieldAria } from "./fields.ts";
import { LOAD_RULES_PATH, REFERENCE_CARD } from "./import.tsx";
import { EditTop, FormCard, Layout } from "./layout.tsx";

/** The form of the rule at position `at`. */
export const loadRuleEditPath = (at: number) =>
  `${LOAD_RULES_PATH}/edit?at=${String(at)}`;

const strings = () => text().import.edit;

/** « Squat, du 01/01/2024 au 30/06/2024 ». */
export const ruleLabel = (r: Pick<LoadRule, "exercise" | "from" | "until">) =>
  strings().rules.label(r.exercise, r.from, r.until);

/** How the rule counts the load, as the list shows it. */
function entryText(r: LoadRule): string {
  const f = strings().rules;
  switch (r.entry.kind) {
    case "add_empty_weight":
      return f.addsEmpty(r.entry.equipment);
    case "not_comparable":
      return f.notComparable(r.entry.comment);
    case "as_entered":
      return f.entries.as_entered;
  }
}

/**
 * The rules in file order, since the first rule covering a set's date wins: each opens
 * its form, and « ↑ » « ↓ » swap it with its neighbour in place.
 */
export function LoadRulesPage({
  rules,
  notice,
}: {
  rules: readonly LoadRule[];
  notice?: string | undefined;
}) {
  const s = strings();
  const f = s.rules;
  const u = s.exercises.users;
  const keys = ruleKeys(rules);
  return (
    <Layout title={`${f.title} · ${text().appName}`} nav="import">
      <EditTop href={`/data#${REFERENCE_CARD}`} label={s.back} />
      <div class="edit-head">
        <h1>{f.title}</h1>
        <a class="button" href={`${LOAD_RULES_PATH}/new`}>
          {s.add}
        </a>
      </div>
      {notice !== undefined && (
        <p class="notice" role="status">
          {notice}
        </p>
      )}
      {rules.length === 0 ? (
        <p class="hint">{f.empty}</p>
      ) : (
        <>
          <p class="hint">{f.hint}</p>
          <ol class="edit-list edit-ordered">
            {rules.map((r, at) => {
              const key = keys[at] ?? "";
              return (
                // The id follows the rule when it moves, so its button keeps the focus.
                <li id={`rule-${key}`}>
                  <a href={loadRuleEditPath(at)}>
                    <strong>{r.exercise}</strong>
                    <span class="muted">
                      {u.rule(r.from, r.until)} · {entryText(r)}
                    </span>
                  </a>
                  <form method="post" action={LOAD_RULES_PATH} data-swap="">
                    <input type="hidden" name="at" value={String(at)} />
                    <input type="hidden" name="key" value={key} />
                    <button
                      type="submit"
                      class="quiet small"
                      name="intent"
                      value="up"
                      aria-label={`${f.up} : ${ruleLabel(r)}`}
                      disabled={at === 0}
                    >
                      ↑
                    </button>
                    <button
                      type="submit"
                      class="quiet small"
                      name="intent"
                      value="down"
                      aria-label={`${f.down} : ${ruleLabel(r)}`}
                      disabled={at === rules.length - 1}
                    >
                      ↓
                    </button>
                  </form>
                </li>
              );
            })}
          </ol>
        </>
      )}
      <script type="module" src="/static/swap.js"></script>
    </Layout>
  );
}

/**
 * The form of one rule, a new one when `typed.at` is empty: exercise, dates, entry
 * (with the equipment or comment it uses), « Placer après », then « Enregistrer »,
 * « Annuler » and, for a saved rule, « Supprimer ».
 */
export function LoadRuleFormPage({
  typed,
  rules,
  exercises,
  equipment,
  problem,
  refused,
}: {
  typed: LoadRuleTyped;
  /** The saved rules, for « Placer après ». */
  rules: readonly LoadRule[];
  /** The names of the catalog. */
  exercises: readonly string[];
  /** The equipment of the empty weights and of the rules. */
  equipment: readonly string[];
  problem?: LoadRuleProblem | undefined;
  /** Problems of the checks between files, which no field explains. */
  refused?: readonly string[] | undefined;
}) {
  const s = strings();
  const f = s.rules;
  const isNew = typed.at === "";
  const original = isNew ? undefined : rules[Number(typed.at)];
  const title = original === undefined ? f.newTitle : ruleLabel(original);
  const marked = (field: LoadRuleProblem["field"], hintId?: string) =>
    fieldAria(problem?.field === field, hintId);
  const exerciseList = [...exercises].sort(compareFrench);
  const equipmentList = [...new Set([...equipment, typed.equipment])]
    .filter((v) => v !== "" && v !== NEW_EQUIPMENT)
    .sort(compareFrench);
  // Without any equipment to pick, « Autre » is the only choice.
  const pickNew =
    typed.equipment === NEW_EQUIPMENT || equipmentList.length === 0;
  const keys = ruleKeys(rules);
  return (
    <Layout title={`${title} · ${text().appName}`} nav="import">
      <EditTop href={LOAD_RULES_PATH} label={f.title} />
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
          action={LOAD_RULES_PATH}
          class="edit-form"
          data-edit-check
        >
          <input type="hidden" name="at" value={typed.at} />
          <input type="hidden" name="key" value={typed.key} />
          <label for="rule-exercise">{f.exercise}</label>
          <select
            id="rule-exercise"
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
          <label for="rule-from">{f.from}</label>
          <input
            type="date"
            id="rule-from"
            name="from"
            value={typed.from}
            required
            {...marked("from")}
          />
          <label for="rule-until">{f.until}</label>
          <input
            type="date"
            id="rule-until"
            name="until"
            value={typed.until}
            {...marked("until", "rule-until-hint")}
          />
          <p class="hint" id="rule-until-hint">
            {f.untilHint}
          </p>
          <label for="rule-entry">{f.entry}</label>
          <select id="rule-entry" name="entry" {...marked("entry")}>
            {LOAD_ENTRY_KINDS.map((k) => (
              <option value={k} selected={k === typed.entry}>
                {f.entries[k]}
              </option>
            ))}
          </select>
          {/* Shown by the style while « Ajouter le poids à vide » is picked. */}
          <div class="rule-equipment">
            <label for="rule-equipment">{f.equipment}</label>
            <select
              id="rule-equipment"
              name="equipment"
              {...marked("equipment")}
            >
              {equipmentList.map((v) => (
                <option value={v} selected={!pickNew && v === typed.equipment}>
                  {v}
                </option>
              ))}
              <option value={NEW_EQUIPMENT} selected={pickNew}>
                {f.otherEquipment}
              </option>
            </select>
            <div class="edit-new">
              <label for="rule-new-equipment">{f.newEquipment}</label>
              <input
                id="rule-new-equipment"
                name="newEquipment"
                value={typed.newEquipment}
                {...marked("equipment")}
              />
            </div>
          </div>
          {/* Shown by the style while « Non comparable » is picked. */}
          <div class="rule-comment">
            <label for="rule-comment">{f.comment}</label>
            <input id="rule-comment" name="comment" value={typed.comment} />
          </div>
          <label for="rule-after">{f.after}</label>
          <select id="rule-after" name="after" {...marked("after")}>
            <option value={AT_START} selected={typed.after === AT_START}>
              {f.atStart}
            </option>
            {rules.map((r, i) => {
              const key = keys[i] ?? "";
              // A rule cannot follow itself.
              if (!isNew && key === typed.key) return null;
              return (
                <option value={key} selected={key === typed.after}>
                  {ruleLabel(r)}
                </option>
              );
            })}
          </select>
          <div class="edit-actions">
            <button type="submit" name="intent" value="save" data-busy={s.busy}>
              {s.save}
            </button>
            <a class="button quiet" href={LOAD_RULES_PATH}>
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
 * The confirmation of a delete, saying what the sets of those dates follow then. With
 * the script, the form page shows it in a window instead.
 */
export function LoadRuleDeletePage({
  rule,
  at,
  ruleKey,
}: {
  rule: LoadRule;
  at: number;
  ruleKey: string;
}) {
  const s = strings();
  const d = s.rules.remove;
  const back = loadRuleEditPath(at);
  const label = ruleLabel(rule);
  return (
    <Layout title={`${d.title} · ${text().appName}`} nav="import">
      <EditTop href={back} label={label} />
      <h1>{d.title}</h1>
      <p>{d.intro(label)}</p>
      <p>{d.effect}</p>
      <form method="post" action={LOAD_RULES_PATH} class="edit-confirm">
        <input type="hidden" name="at" value={String(at)} />
        <input type="hidden" name="key" value={ruleKey} />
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
