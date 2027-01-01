import type { PropsWithChildren } from "hono/jsx";
import type { Model } from "../../assistant/provider.ts";
import type { AssistantErrorKind } from "../../assistant/errors.ts";
import {
  type AssistantProvider,
  type SavedAccess,
} from "../../db/assistant-settings.ts";
import type { Rates } from "../../db/assistant-usage.ts";
import { ASSISTANT_PROVIDERS } from "../../db/schema.ts";
import {
  keyEnd,
  type AccessProblem,
  type TypedAccess,
} from "../assistant-form.ts";
import { rateText } from "../assistant-cost.ts";
import type { RatesField, TypedRates } from "../assistant-rates-form.ts";
import { text } from "../language.ts";
import { numberText } from "../standard-form.ts";
import { ERROR_ID, fieldAria } from "./fields.ts";
import { FoldRow, RowActions } from "./fold-row.tsx";
import { FormCard } from "./layout.tsx";
import { SecretInput } from "./secret-input.tsx";

export const ASSISTANT_CARD = "assistant-card";
export const ASSISTANT_RATES = "assistant-rates";
const ACCESS_ROW = "assistant-access";
const MODEL_ROW = "assistant-model";
const KEY_HINT_ID = "assistant-key-hint";

/** Why a provider failed, as its `AssistantError` tells it. */
export interface ProviderProblem {
  readonly kind: AssistantErrorKind;
  readonly detail?: string | undefined;
}

export type AssistantOutcome =
  | { readonly kind: "saved" | "deleted" | "model" | "works" | "no_tools" }
  | { readonly kind: "failed"; readonly problem: ProviderProblem };

export interface AssistantSection {
  readonly access: SavedAccess | undefined;
  readonly outcome?: AssistantOutcome | undefined;
  /** A refused access form. */
  readonly refused?:
    | { readonly problem: AccessProblem; readonly typed: TypedAccess }
    | undefined;
  /** Set while a model is being picked: the provider's list, or why there is none. */
  readonly picking?: ModelPicking | undefined;
  /** The models used so far or with rates, by name. */
  readonly models: readonly RatedModel[];
  readonly rates?: RatesState | undefined;
}

export interface RatedModel {
  readonly model: string;
  readonly rates?: Rates | undefined;
  /** The provider gives the price itself. */
  readonly priced: boolean;
}

/** Where the rates of one model stand: their form open, refused or just saved. */
export interface RatesState {
  readonly model: string;
  readonly saved?: boolean;
  /** A refused form. */
  readonly refused?:
    { readonly typed: TypedRates; readonly field: RatesField } | undefined;
}

export interface ModelPicking {
  readonly models: readonly Model[] | ProviderProblem;
  /** The form was sent without a name. */
  readonly missing?: boolean;
}

/** What a provider's problem means for the user. */
export function problemText(
  problem: ProviderProblem,
  provider: AssistantProvider,
): string {
  const e = text().assistant.errors;
  if (problem.kind === "rejected") return e.rejected(problem.detail ?? "");
  if (problem.kind === "unreadable" && provider === "compatible") {
    return e.unreadableAddress;
  }
  return e[problem.kind];
}

/** "Anthropic (Claude) · key …a1b2", or the host of a compatible provider. */
function accessSummary(access: SavedAccess): string {
  const a = text().settings.assistant;
  const name =
    access.address === undefined
      ? a.providers[access.provider].label
      : new URL(access.address).host;
  const key =
    access.apiKey === undefined
      ? access.keyLost
        ? a.keyLost
        : a.noKey
      : a.keySaved(keyEnd(access.apiKey));
  return `${name} · ${key}`;
}

/** The providers, and beside them on a wide screen what the picked one needs. */
function AccessForm({
  access,
  refused,
  children,
}: PropsWithChildren<Pick<AssistantSection, "access" | "refused">>) {
  const a = text().settings.assistant;
  const typed = refused?.typed;
  const provider = typed === undefined ? access?.provider : typed.provider;
  const noKey =
    typed?.noKey ??
    (access !== undefined && access.apiKey === undefined && !access.keyLost);
  const wrong = (field: AccessProblem["field"]) =>
    refused?.problem.field === field;
  const end = access?.apiKey === undefined ? undefined : keyEnd(access.apiKey);
  return (
    <form
      method="post"
      action={`/settings/assistant#${ASSISTANT_CARD}`}
      class="assistant-form"
      data-swap=""
    >
      <fieldset
        class="options"
        role="radiogroup"
        {...fieldAria(wrong("provider"))}
      >
        <legend>{a.provider}</legend>
        {ASSISTANT_PROVIDERS.map((option) => (
          <label class="option">
            <input
              type="radio"
              name="provider"
              value={option}
              checked={option === provider}
              required
            />
            <span>{a.providers[option].label}</span>
            <small>{a.providers[option].hint}</small>
          </label>
        ))}
      </fieldset>
      <div>
        <div class="for-compatible">
          <label for="assistant-address">{a.address}</label>
          <p class="hint" id="assistant-address-hint">
            {a.addressHint}
          </p>
          <input
            id="assistant-address"
            name="address"
            type="text"
            inputmode="url"
            autocomplete="off"
            autocapitalize="none"
            spellcheck={false}
            value={typed?.address ?? access?.address ?? ""}
            {...fieldAria(wrong("address"), "assistant-address-hint")}
          />
        </div>
        <label for="assistant-key">{a.key}</label>
        <p class="hint" id={KEY_HINT_ID}>
          {access?.apiKey === undefined ? a.keyHint : a.keepHint(end)}
        </p>
        <SecretInput
          id="assistant-key"
          name="key"
          autocomplete="off"
          {...fieldAria(wrong("key"), KEY_HINT_ID)}
        />
        <label class="check for-compatible">
          <input type="checkbox" name="no-key" value="on" checked={noKey} />
          {a.noKeyNeeded}
        </label>
        <p class="hint assistant-sent">{a.sent}</p>
        {children}
      </div>
    </form>
  );
}

function AccessError({ refused }: Pick<AssistantSection, "refused">) {
  if (refused === undefined) return null;
  const p = text().settings.assistant.problems;
  const { field, reason } = refused.problem;
  const message =
    field === "provider"
      ? p.provider
      : field === "address"
        ? p.address
        : reason === "invalid"
          ? p.keyInvalid
          : p.keyMissing;
  return (
    <p class="error" role="alert" id={ERROR_ID}>
      {message}
    </p>
  );
}

/** Picks a model in the provider's list, or by its name. `children`: the buttons. */
export function ModelForm({
  current,
  provider,
  picking,
  hint,
  children,
  ...form
}: PropsWithChildren<{
  current: string | undefined;
  provider: AssistantProvider;
  picking: ModelPicking;
  /** What the choice holds for. */
  hint: string;
  action: string;
  "data-swap"?: "";
  "data-chat"?: "model";
}>) {
  const a = text().settings.assistant;
  const models = "kind" in picking.models ? [] : picking.models;
  // A name left empty is asked again, in its field.
  const other =
    picking.missing === true || !models.some((model) => model.id === current);
  return (
    <form method="post" class="assistant-form one-column" {...form}>
      {"kind" in picking.models ? (
        <p class="alert">
          {a.noList} {problemText(picking.models, provider)}
        </p>
      ) : (
        models.length === 0 && <p class="alert">{a.emptyList}</p>
      )}
      {picking.missing === true && (
        <p class="error" role="alert" id={ERROR_ID}>
          {a.problems.model}
        </p>
      )}
      {models.length > 0 && (
        <>
          <label for="assistant-listed">{a.models}</label>
          <select id="assistant-listed" name="listed">
            {models.map(({ id, name }) => (
              <option value={id} selected={!other && id === current}>
                {name ?? id}
              </option>
            ))}
            <option value="" selected={other && current !== undefined}>
              {a.otherModel}
            </option>
          </select>
        </>
      )}
      <div class={models.length > 0 ? "typed-model or-listed" : "typed-model"}>
        <label for="assistant-typed">{a.modelName}</label>
        <p class="hint" id="assistant-typed-hint">
          {a.modelNameHint}
        </p>
        <input
          id="assistant-typed"
          name="typed"
          type="text"
          autocomplete="off"
          autocapitalize="none"
          spellcheck={false}
          maxlength={200}
          value={other && picking.missing !== true ? (current ?? "") : ""}
          {...fieldAria(picking.missing === true, "assistant-typed-hint")}
        />
      </div>
      <p class="hint">{hint}</p>
      <div class="row-actions">{children}</div>
    </form>
  );
}

function Outcome({ access, outcome }: AssistantSection) {
  if (outcome === undefined) return null;
  const o = text().settings.assistant.outcomes;
  const model = access?.model ?? "";
  const refused = (message: string) => (
    <p class="error" role="alert">
      {message}
    </p>
  );
  const done = (message: string) => (
    <p class="notice" role="status">
      {message}
    </p>
  );
  switch (outcome.kind) {
    case "failed":
      return refused(
        problemText(outcome.problem, access?.provider ?? "compatible"),
      );
    case "no_tools":
      return refused(o.noTools(model));
    case "works":
      return done(o.works(model));
    case "model":
      return done(o.model(model));
    case "saved":
    case "deleted":
      return done(o[outcome.kind]);
  }
}

/** What each model costs, for the providers that do not give the price themselves. */
function RatesRows({
  models,
  state,
}: {
  models: readonly RatedModel[];
  state: RatesState | undefined;
}) {
  if (models.length === 0) return null;
  const r = text().settings.assistant.rates;
  return (
    <div class="account-row assistant-rates" id={ASSISTANT_RATES}>
      <div class="fold-line">
        <span class="account-what">
          <b>{r.title}</b>
          <span>{r.hint}</span>
        </span>
      </div>
      {models.map(({ model, rates, priced }, i) => {
        const mine = state?.model === model ? state : undefined;
        const refused = mine?.refused;
        const id = `assistant-rate-${String(i)}`;
        const field = (name: RatesField, label: string) => (
          <div>
            <label for={`${id}-${name}`}>{label}</label>
            <input
              id={`${id}-${name}`}
              name={name}
              type="text"
              inputmode="decimal"
              autocomplete="off"
              value={
                refused === undefined
                  ? rates === undefined
                    ? ""
                    : numberText(rates[name])
                  : refused.typed[name]
              }
              {...fieldAria(refused?.field === name, `${id}-hint`)}
            />
          </div>
        );
        return (
          <FoldRow
            id={id}
            title={model}
            value={
              rates !== undefined
                ? r.value(rateText(rates.input), rateText(rates.output))
                : priced
                  ? r.given
                  : r.none
            }
            open={mine !== undefined && mine.saved !== true}
            saved={
              mine?.saved === true && (
                <p class="notice" role="status">
                  {rates === undefined ? r.removed : r.saved}
                </p>
              )
            }
          >
            {refused !== undefined && (
              <p class="error" role="alert" id={ERROR_ID}>
                {r.invalid}
              </p>
            )}
            <form
              method="post"
              action={`/settings/assistant/rates#${ASSISTANT_RATES}`}
              class="assistant-form one-column"
              data-swap=""
            >
              <input type="hidden" name="model" value={model} />
              <p class="hint" id={`${id}-hint`}>
                {r.formHint}
                {rates !== undefined && ` ${r.clearHint}`}
              </p>
              <div class="rate-fields">
                {field("input", r.sent)}
                {field("output", r.received)}
              </div>
              <RowActions submit={r.save} />
            </form>
          </FoldRow>
        );
      })}
    </div>
  );
}

/**
 * How to reach the AI. Without an access, the form alone; then one line for the access,
 * one for the model with its "Test" button, and the button that deletes the key.
 */
export function AssistantSettingsCard({
  section,
}: {
  section: AssistantSection;
}) {
  const { access, outcome, refused, picking, models, rates } = section;
  const a = text().settings.assistant;
  return (
    <FormCard id={ASSISTANT_CARD} className="group-wide">
      <h3>{a.title}</h3>
      <p class="hint">{a.hint}</p>
      {access === undefined ? (
        <>
          <Outcome {...section} />
          <AccessError refused={refused} />
          <AccessForm access={access} refused={refused}>
            <button type="submit">{a.save}</button>
          </AccessForm>
        </>
      ) : (
        <>
          {access.keyLost && <p class="alert">{a.keyLostWhy}</p>}
          <FoldRow
            id={ACCESS_ROW}
            title={a.access}
            value={accessSummary(access)}
            open={refused !== undefined || access.keyLost}
            saved={outcome?.kind === "saved" && <Outcome {...section} />}
          >
            <AccessError refused={refused} />
            <AccessForm access={access} refused={refused}>
              <RowActions submit={a.save} />
            </AccessForm>
          </FoldRow>
          <div class="account-row" id={MODEL_ROW}>
            <div class="fold-line">
              <span class="account-what">
                <b>{a.model}</b>
                <span>{access.model ?? a.noModel}</span>
              </span>
              <span class="fold-buttons">
                {access.model !== undefined && picking === undefined && (
                  <form
                    method="post"
                    action={`/settings/assistant/test#${ASSISTANT_CARD}`}
                    data-swap=""
                  >
                    <button
                      type="submit"
                      class="quiet account-edit"
                      data-busy={a.testing}
                    >
                      {a.test}
                    </button>
                  </form>
                )}
                {picking === undefined && (
                  <a
                    class="button quiet account-edit"
                    href={`/settings?assistant=models#${ASSISTANT_CARD}`}
                    data-swap=""
                    data-wait={a.loading}
                  >
                    {text().settings.edit}
                  </a>
                )}
              </span>
            </div>
            {outcome?.kind !== "saved" && <Outcome {...section} />}
            {picking !== undefined && (
              <ModelForm
                current={access.model}
                provider={access.provider}
                picking={picking}
                hint={a.modelScope}
                action={`/settings/assistant/model#${ASSISTANT_CARD}`}
                data-swap=""
              >
                <a
                  class="button quiet"
                  href={`/settings#${ASSISTANT_CARD}`}
                  data-swap=""
                >
                  {text().settings.cancel}
                </a>
                <button type="submit">{a.saveModel}</button>
              </ModelForm>
            )}
          </div>
          <RatesRows models={models} state={rates} />
          <div class="account-row">
            <form
              method="post"
              action={`/settings/assistant/delete#${ASSISTANT_CARD}`}
              class="assistant-delete"
              data-swap=""
            >
              <button type="submit" class="quiet account-edit">
                {a.delete}
              </button>
            </form>
          </div>
        </>
      )}
    </FormCard>
  );
}
