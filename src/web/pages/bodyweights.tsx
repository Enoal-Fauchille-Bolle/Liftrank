import type { DatedBodyweight, IsoDate } from "../../ranking/index.ts";
import type { UncoveredSessions } from "../bodyweight-notice.ts";
import { BODYWEIGHT_MAX, BODYWEIGHT_MIN, kgText } from "../bodyweight-form.ts";
import { strings } from "../strings.ts";
import { ERROR_ID, fieldAria } from "./fields.ts";
import { FormCard } from "./layout.tsx";

export const BODYWEIGHT_CARD = "bodyweight-card";

/** The forms of the card: add a weight, change or delete one, date the undated one. */
export type BodyweightForm = "add" | "row" | "undated";

/** What the last weight form did: a message, and for a refusal the field to mark. */
export type BodyweightOutcome =
  | { readonly kind: "saved"; readonly message: string }
  | {
      readonly kind: "error";
      readonly message: string;
      readonly form: BodyweightForm;
      readonly field: "date" | "weight";
      /** The row a refused change concerns. */
      readonly row?: IsoDate;
      /** What the visitor typed, shown again. */
      readonly typed?: { readonly date: string; readonly weight: string };
    };

export interface BodyweightSection {
  /** Oldest first, as stored. */
  readonly weights: readonly DatedBodyweight[];
  /** The weight stored before weights had dates, if still there. */
  readonly undated?: number | undefined;
  readonly uncovered?: UncoveredSessions | undefined;
  readonly today: IsoDate;
  /** The date the alert's button put in the add form. */
  readonly fill?: IsoDate | undefined;
  readonly outcome?: BodyweightOutcome | undefined;
}

const action = (path: string) => `${path}#${BODYWEIGHT_CARD}`;
/** A number field takes a dot, whatever the language of the page. */
const fieldValue = (kg: number) => String(kg);

function Outcome({ outcome }: { outcome: BodyweightOutcome | undefined }) {
  if (outcome === undefined) return null;
  return outcome.kind === "saved" ? (
    <p class="notice" role="status">
      {outcome.message}
    </p>
  ) : (
    <p class="error" role="alert" id={ERROR_ID}>
      {outcome.message}
    </p>
  );
}

/**
 * The dated weights, newest first, each changed or deleted on its row, and a form to add
 * one. Alerts at the top say which sessions no weight covers, and offer to date the
 * weight stored before weights had dates.
 */
export function BodyweightCard({
  section,
  order,
}: {
  section: BodyweightSection;
  /** Its place on a phone (`FormCard`). */
  order?: number;
}) {
  const s = strings.settings.bodyweight;
  const { weights, undated, uncovered, today, outcome } = section;
  const error = outcome?.kind === "error" ? outcome : undefined;
  const marked = (
    form: BodyweightForm,
    field: "date" | "weight",
    row?: IsoDate,
  ) =>
    fieldAria(
      error?.form === form && error.field === field && error.row === row,
    );
  const typed = error?.form === "add" ? error.typed : undefined;
  const undatedTyped = error?.form === "undated" ? error.typed : undefined;
  return (
    <FormCard className="bodyweight-card" id={BODYWEIGHT_CARD} order={order}>
      <h2>{s.title}</h2>
      <Outcome outcome={outcome} />
      {undated !== undefined && (
        <div class="alert">
          <p>{s.undated(kgText(undated))}</p>
          <form
            method="post"
            action={action("/settings/undated-bodyweight")}
            data-swap=""
          >
            <label for="undated-date">{s.date}</label>
            <input
              id="undated-date"
              name="date"
              type="date"
              max={today}
              value={undatedTyped?.date ?? uncovered?.from ?? today}
              required
              {...marked("undated", "date")}
            />
            <button type="submit">{s.undatedSubmit}</button>
          </form>
        </div>
      )}
      {uncovered !== undefined && (
        <div class="alert">
          <p>{strings.bodyweight.uncovered(uncovered)}</p>
          <a
            class="button quiet"
            href={action(`/settings?fill=${uncovered.from}`)}
            data-swap=""
          >
            {s.fill}
          </a>
        </div>
      )}
      <form method="post" action={action("/settings/bodyweights")} data-swap="">
        <div class="weight-add">
          <div>
            <label for="bodyweight-date">{s.date}</label>
            <input
              id="bodyweight-date"
              name="date"
              type="date"
              max={today}
              value={typed?.date ?? section.fill ?? today}
              required
              {...marked("add", "date")}
            />
          </div>
          <div>
            <label for="bodyweight-weight">{s.weight}</label>
            <input
              id="bodyweight-weight"
              name="bodyweight"
              type="number"
              inputmode="decimal"
              min={BODYWEIGHT_MIN}
              max={BODYWEIGHT_MAX}
              step="0.1"
              value={typed?.weight ?? ""}
              required
              {...marked("add", "weight")}
            />
          </div>
        </div>
        <button type="submit">{s.add}</button>
      </form>
      {weights.length === 0 ? (
        <p class="hint weights-empty">{s.empty}</p>
      ) : (
        <ul class="weights" aria-label={s.list}>
          {[...weights].reverse().map((w) => {
            const id = `bodyweight-${w.date}`;
            const rowTyped =
              error?.form === "row" && error.row === w.date
                ? error.typed?.weight
                : undefined;
            return (
              <li>
                <form
                  class="weight-row"
                  method="post"
                  action={action(`/settings/bodyweights/${w.date}`)}
                  data-swap=""
                >
                  <label class="weight-date" for={id}>
                    <span aria-hidden="true">
                      {w.date.split("-").reverse().join("/")}
                    </span>
                    <span class="visually-hidden">{s.rowWeight(w.date)}</span>
                  </label>
                  <input
                    id={id}
                    name="bodyweight"
                    type="number"
                    inputmode="decimal"
                    min={BODYWEIGHT_MIN}
                    max={BODYWEIGHT_MAX}
                    step="0.1"
                    value={rowTyped ?? fieldValue(w.bodyweight)}
                    required
                    {...marked("row", "weight", w.date)}
                  />
                  <span class="weight-unit" aria-hidden="true">
                    kg
                  </span>
                  {/* Not "action": a field of that name hides the form's address. */}
                  <button type="submit" name="intent" value="save">
                    {s.save}
                  </button>
                  <button
                    type="submit"
                    class="quiet"
                    name="intent"
                    value="delete"
                    formnovalidate
                  >
                    {s.delete}
                  </button>
                </form>
              </li>
            );
          })}
        </ul>
      )}
    </FormCard>
  );
}
