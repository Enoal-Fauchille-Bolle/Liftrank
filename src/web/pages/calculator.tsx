import { MAX_RIR } from "../../ranking/index.ts";
import type { RankEmblem } from "../../reference/types.ts";
import {
  EFFORT_LIMITS,
  EXACT_FIELDS,
  EXACT_KEYS,
  fieldLimits,
  formKey,
  STEPS,
  type CalculatorView,
  type EffortUnit,
  type Field,
  type FieldError,
  type Result,
  tierField,
  tierFits,
} from "../calculator.ts";
import { frenchDate } from "../history.ts";
import { Emblem, rankColor, rankStyle } from "./emblem.tsx";
import { measureText, strongerText } from "./exercise.tsx";
import { ERROR_ID, fieldAria } from "./fields.ts";
import { Segments } from "./home.tsx";
import { Layout } from "./layout.tsx";
import { MissingData } from "./missing.tsx";
import { NeededSection } from "./needed.tsx";
import { localized, text } from "../language.ts";

type Emblems = ReadonlyMap<string, RankEmblem>;
type Ready = Extract<CalculatorView, { state: "ready" }>;

/** The form of the restore button, as `RESTORE_FORM` in `client/calculator.ts`. */
const RESTORE_FORM = "calc-restore";
/** The calculator form, which the rows of the tiers send from outside it. */
const CALC_FORM = "calc-form";
/** Start of the id of each row button of the tiers, followed by its index. */
const TIER_ID = "tier-";

const numberFormat = localized(
  (locale) =>
    new Intl.NumberFormat(locale, {
      maximumFractionDigits: 1,
    }),
);
const format = (n: number) => numberFormat().format(n);

function errorText(field: Field, error: FieldError, unit: EffortUnit): string {
  const e = text().calculator.errors;
  const label =
    field === "effort"
      ? text().calculator.units[unit]
      : text().calculator.labels[field];
  switch (error.kind) {
    case "required":
      return e.required(label);
    case "number":
      return e.number(label);
    case "range":
      return e.range(label, format(error.min), format(error.max));
    case "whole":
      return e.whole(label);
    case "half":
      return e.half(label);
  }
}

/** A value of the quantity the tiers are stated in: kg, reps or a duration. */
function quantityText(view: Ready, x: number): string {
  switch (view.exercise.measure) {
    case "time":
      return text().home.duration(x);
    case "reps":
      return `${format(x)} ${text().home.units.reps}`;
    default:
      return `${format(x)} kg`;
  }
}

/** "RIR 2" or "RPE 8", blank meaning to failure. */
function effortText(view: Ready): string {
  const typed = view.values.effort.trim();
  const unit = text().calculator.units[view.unit];
  if (typed !== "") return `${unit} ${typed}`;
  return `${unit} ${format(view.unit === "rir" ? 0 : 10)}`;
}

function tiersNote(view: Ready): string {
  const t = text().calculator.tiersFor;
  if (view.exercise.measure === "time") return t.time;
  if (view.exercise.measure === "reps") {
    // A blank lest reads as 0, which leaves it out of the note.
    const added = Number(view.values.added.trim().replace(",", "."));
    return t.reps(effortText(view), added > 0 ? format(added) : undefined);
  }
  if (view.mode === "e1rm") return t.e1rm;
  return t.sets(Number(view.values.reps), effortText(view));
}

/** Two or more choices drawn as one segmented control; the form sends the checked one. */
function Switch({
  legend,
  name,
  options,
  checked,
}: {
  legend: string;
  name: string;
  options: readonly { value: string; label: string }[];
  checked: string;
}) {
  return (
    <fieldset class="switch">
      <legend>{legend}</legend>
      <div>
        {options.map((o) => (
          <label>
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={o.value === checked}
            />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function hintOf(view: Ready, field: Field): string | undefined {
  const h = text().calculator.hints;
  switch (field) {
    case "load":
      return view.hint.kind === "add_empty_weight"
        ? h.added(format(view.hint.kg), view.hint.equipment)
        : undefined;
    case "added":
      return view.hint.kind === "add_empty_weight"
        ? `${h.added(format(view.hint.kg), view.hint.equipment)} ${h.noAdded}`
        : h.noAdded;
    case "effort":
      return h[view.unit];
    case "e1rm":
      return h.e1rm;
    case "bodyweight":
      return view.profileBodyweight === undefined
        ? h.noBodyweight
        : h.bodyweight(format(view.profileBodyweight));
    default:
      return undefined;
  }
}

function NumberField({ view, field }: { view: Ready; field: Field }) {
  const s = text().calculator;
  const id = `calc-${field}`;
  const hint = hintOf(view, field);
  const hintId = hint === undefined ? undefined : `${id}-hint`;
  const effort = field === "effort" ? EFFORT_LIMITS[view.unit] : undefined;
  const limits = fieldLimits(field, view.unit);
  const clamp = view.clamped.get(field);
  const noteId = clamp === undefined ? undefined : `${id}-note`;
  const capped = field === "effort" && view.effortCapped;
  const capId = capped ? `${id}-cap` : undefined;
  const described =
    [hintId, noteId, capId].filter((i) => i !== undefined).join(" ") ||
    undefined;
  return (
    <div class="calc-field">
      <label for={id}>
        {field === "effort" ? s.units[view.unit] : s.labels[field]}
      </label>
      {hint !== undefined && (
        <p class="hint" id={hintId}>
          {hint}
        </p>
      )}
      {/* The − and + buttons show only once the live script runs; it reads the step and limits here.
          An empty effort means to failure, so the buttons start from RIR 0 or RPE 10. */}
      <div
        class="stepper"
        data-step={String(STEPS[field])}
        data-min={String(limits.min)}
        data-max={String(limits.max)}
        data-empty={
          field === "effort"
            ? String(view.unit === "rir" ? limits.min : limits.max)
            : undefined
        }
      >
        <button
          type="button"
          class="step-down"
          id={`${id}-down`}
          aria-label={s.stepDown[field]}
          aria-controls={id}
        >
          −
        </button>
        <input
          id={id}
          name={field}
          value={view.values[field]}
          inputmode={
            field === "reps" || field === "duration" ? "numeric" : "decimal"
          }
          autocomplete="off"
          placeholder={
            effort === undefined
              ? undefined
              : `${format(effort.min)} – ${format(effort.max)}`
          }
          {...fieldAria(view.errors.has(field), described)}
        />
        <button
          type="button"
          class="step-up"
          id={`${id}-up`}
          aria-label={s.stepUp[field]}
          aria-controls={id}
        >
          +
        </button>
      </div>
      {clamp !== undefined && (
        <p class="hint field-note" id={noteId}>
          {s.clamped(format(clamp.to), clamp.bound)}
        </p>
      )}
      {capped && (
        <p class="hint field-note" id={capId}>
          {s.capped[view.unit](
            format(view.unit === "rir" ? MAX_RIR : 10 - MAX_RIR),
          )}
        </p>
      )}
    </div>
  );
}

function CalculatorForm({ view }: { view: Ready }) {
  const s = text().calculator;
  return (
    <form
      id={CALC_FORM}
      method="get"
      action="/calculator"
      class="calc-form form-card"
    >
      <div class="form-body">
        {/* What the form was showing, so the server tells a change of exercise or unit from a new value. */}
        <input
          type="hidden"
          name="prev"
          value={formKey(view.exercise.name, view.mode)}
        />
        <input type="hidden" name="prevUnit" value={view.unit} />
        {/* The other mode's values and the unrounded ones, so a change of mode converts them exactly. */}
        {view.carried.map((field) => (
          <input type="hidden" name={field} value={view.values[field]} />
        ))}
        {view.carried.includes("effort") && (
          <input type="hidden" name="unit" value={view.unit} />
        )}
        {EXACT_FIELDS.map((field) => {
          const n = view.exact[field];
          return n === undefined ? null : (
            <input type="hidden" name={EXACT_KEYS[field]} value={String(n)} />
          );
        })}
        {view.errors.size > 0 && (
          <div class="error" id={ERROR_ID} role="alert">
            <p>{s.errorTitle}</p>
            <ul>
              {[...view.errors].map(([field, error]) => (
                <li>{errorText(field, error, view.unit)}</li>
              ))}
            </ul>
          </div>
        )}
        <label for="calc-exercise">{s.exercise}</label>
        <select id="calc-exercise" name="exercise">
          {view.groups.map((g) => (
            <optgroup label={g.muscle}>
              {g.exercises.map((e) => (
                <option value={e.name} selected={e.name === view.exercise.name}>
                  {e.name}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        {view.exercise.measure === "1rm" && (
          <Switch
            legend={s.mode}
            name="mode"
            checked={view.mode}
            options={[
              { value: "sets", label: s.modes.sets },
              { value: "e1rm", label: s.modes.e1rm },
            ]}
          />
        )}
        {view.fields.includes("effort") && (
          <Switch
            legend={s.unit}
            name="unit"
            checked={view.unit}
            options={[
              { value: "rir", label: s.units.rir },
              { value: "rpe", label: s.units.rpe },
            ]}
          />
        )}
        <div class="calc-fields">
          {view.fields.map((field) => (
            <NumberField view={view} field={field} />
          ))}
        </div>
        {view.restore !== undefined && (
          // Sends its own form, so Enter in a field still presses the calculate button.
          <button type="submit" form={RESTORE_FORM} class="restore">
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path d="M4 5v5h5M4.6 10a8 8 0 1 1 1.4 7" />
            </svg>
            {s.restore(frenchDate(view.restore.date))}
          </button>
        )}
        <button type="submit">{s.submit}</button>
      </div>
    </form>
  );
}

/**
 * What the restore button sends: the exercise and the mode, so the server fills the form
 * with the best set, in RIR with the profile body weight. The live script does it without a reload.
 */
function RestoreForm({ view }: { view: Ready }) {
  return (
    <form id={RESTORE_FORM} method="get" action="/calculator" hidden>
      <input type="hidden" name="exercise" value={view.exercise.name} />
      <input type="hidden" name="mode" value={view.mode} />
      <input type="hidden" name="restore" value="1" />
    </form>
  );
}

function ResultCard({
  view,
  result,
  emblems,
}: {
  view: Ready;
  result: Result;
  emblems: Emblems;
}) {
  const s = text().calculator;
  const home = text().home;
  const emblem = emblems.get(result.rank);
  const top = result.current === result.tiers.length - 1;
  const next =
    result.next === undefined
      ? undefined
      : s.next(
          result.next.rank,
          quantityText(view, result.next.min),
          quantityText(view, result.next.missing),
        );
  return (
    <section class="hero ranked calc-result" style={rankStyle(emblem)}>
      <div class="band" aria-hidden="true"></div>
      <div class="hero-body">
        <div class="hero-plate">
          <Emblem rank={result.rank} emblem={emblem} size={140} big />
        </div>
        <div class="hero-text">
          <p class="eyebrow">{s.eyebrow}</p>
          <p class="rank-name">{result.rank}</p>
          {top ? (
            <p class="score">
              <strong>{home.topRank}</strong>
            </p>
          ) : (
            <p class="score">
              <strong>{result.points}</strong>
              <span>{home.outOf}</span>
            </p>
          )}
          <Segments
            points={result.points}
            top={top}
            color={rankColor(emblem)}
          />
          {next !== undefined && (
            <p class="to-next">
              {next.label}
              <strong>{next.rank}</strong>
              {next.rest}
            </p>
          )}
          <p class="calc-facts">
            <strong>
              {measureText(view.exercise.measure ?? "1rm", result.value)}
            </strong>
            <span>{strongerText(result.percentile)}</span>
          </p>
        </div>
      </div>
      {(view.best !== undefined || view.bodyweightChanged) && (
        <div class="as-of">
          {view.best !== undefined && (
            <p>
              {view.best.converted === undefined
                ? s.best(frenchDate(view.best.date))
                : s.bestConverted(
                    frenchDate(view.best.date),
                    format(view.best.converted.logged),
                    format(view.best.converted.today),
                  )}
            </p>
          )}
          {view.bodyweightChanged && view.profileBodyweight !== undefined && (
            <p>{s.bodyweightChanged(format(view.profileBodyweight))}</p>
          )}
        </div>
      )}
    </section>
  );
}

/** A row of the tiers: the plate, the rank and the smallest value that reaches it. */
function TierContent({
  view,
  tier,
  emblem,
}: {
  view: Ready;
  tier: Result["tiers"][number];
  emblem: RankEmblem | undefined;
}) {
  return (
    <>
      <Emblem rank={tier.rank} emblem={emblem} size={32} />
      <span class="name">{tier.rank}</span>
      <span class="min">
        {tier.min === undefined
          ? text().calculator.unreachable
          : quantityText(view, tier.min)}
      </span>
    </>
  );
}

function Tiers({
  view,
  result,
  emblems,
}: {
  view: Ready;
  result: Result;
  emblems: Emblems;
}) {
  const s = text().calculator;
  const field = tierField(view.exercise.measure ?? "1rm", view.mode);
  return (
    <section class="tiers">
      <div class="section-head">
        <h2>{s.tiers}</h2>
      </div>
      <p class="hint">{tiersNote(view)}</p>
      <ol>
        {result.tiers.map((tier, i) => (
          <li
            class={
              i < result.current
                ? "done"
                : i === result.current
                  ? "current"
                  : "ahead"
            }
            aria-current={i === result.current ? "true" : undefined}
          >
            {tierFits(field, tier.min) ? (
              // Sends the calculator form with this row, which puts its value in the field.
              <button
                type="submit"
                form={CALC_FORM}
                name="tier"
                value={String(i)}
                id={`${TIER_ID}${String(i)}`}
                class="tier"
                aria-label={s.tryTier(tier.rank, quantityText(view, tier.min))}
              >
                <TierContent
                  view={view}
                  tier={tier}
                  emblem={emblems.get(tier.rank)}
                />
              </button>
            ) : (
              <div class="tier">
                <TierContent
                  view={view}
                  tier={tier}
                  emblem={emblems.get(tier.rank)}
                />
              </div>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

/** How the result is worked out, for the measure of the exercise only. */
function MethodNotes({ view }: { view: Ready }) {
  const n = text().calculator.notes;
  const lines =
    view.exercise.measure === "time"
      ? [n.time]
      : view.exercise.measure === "reps"
        ? [n.reps, n.rirCap(MAX_RIR), n.added]
        : [n.epley, n.rirCap(MAX_RIR), n.comparison];
  return (
    <section class="method-notes">
      <h2>{n.title}</h2>
      {[...lines, n.percentile].map((line) => (
        <p>{line}</p>
      ))}
    </section>
  );
}

export function CalculatorPage({
  view,
  emblems,
}: {
  view: CalculatorView | { readonly state: "no-reference" };
  emblems: Emblems;
}) {
  const s = text().calculator;
  return (
    <Layout title={`${s.title} · ${text().appName}`} nav="calculator">
      <h1>{s.title}</h1>
      {view.state === "no-reference" ? (
        <MissingData state="no-reference" />
      ) : view.state === "no-exercises" ? (
        <p class="muted">{s.noExercises}</p>
      ) : (
        <>
          <p class="muted">{s.intro}</p>
          <div class="calc-grid">
            <CalculatorForm view={view} />
            {view.restore !== undefined && <RestoreForm view={view} />}
            {view.result !== undefined && (
              <div class="calc-output">
                <ResultCard
                  view={view}
                  result={view.result}
                  emblems={emblems}
                />
                {view.needed !== undefined && (
                  // A column presses the row of the tiers with the same rank.
                  <NeededSection
                    name={view.exercise.name}
                    chart={view.needed}
                    emblems={emblems}
                    script={false}
                    press={TIER_ID}
                  />
                )}
                <Tiers view={view} result={view.result} emblems={emblems} />
                <MethodNotes view={view} />
              </div>
            )}
          </div>
          {/* Filled by the live script, which replaces the result instead of reloading the page. */}
          <p id="calc-status" class="visually-hidden" role="status"></p>
          <script type="module" src="/static/calculator.js"></script>
          {/* Loaded once here: the chart section comes and goes with each live update. */}
          <script type="module" src="/static/chart.js"></script>
        </>
      )}
    </Layout>
  );
}
