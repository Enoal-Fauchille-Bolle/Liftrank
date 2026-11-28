import type { ReplacedBodyweight } from "../../db/bodyweights.ts";
import type { DatedBodyweight } from "../../ranking/index.ts";
import { ERROR_ID } from "./fields.ts";
import { FormCard, Layout } from "./layout.tsx";
import { localized, text } from "../language.ts";

const numberFormat = localized(
  (locale) =>
    new Intl.NumberFormat(locale, {
      maximumFractionDigits: 2,
    }),
);
const format = (n: number) => numberFormat().format(n);

/** What the weights of `profile.json` change, and the sessions left without one. */
export interface WeightMerge {
  readonly added: readonly DatedBodyweight[];
  readonly replaced: readonly ReplacedBodyweight[];
  readonly warning?: string;
}

/** The modal of the live script asks only when the weights change or leave sessions out. */
export const needsConfirmation = (merge: WeightMerge) =>
  merge.added.length > 0 ||
  merge.replaced.length > 0 ||
  merge.warning !== undefined;

function MergeLists({ merge }: { merge: WeightMerge }) {
  const s = text().import.bodyweights;
  return (
    <>
      {merge.added.length > 0 && (
        <>
          <p>{s.added}</p>
          <ul>
            {merge.added.map((w) => (
              <li>{s.line(w.date, format(w.bodyweight))}</li>
            ))}
          </ul>
        </>
      )}
      {merge.replaced.length > 0 && (
        <>
          <p>{s.replaced}</p>
          <ul>
            {merge.replaced.map((w) => (
              <li>
                {s.replacedLine(w.date, format(w.stored), format(w.incoming))}
              </li>
            ))}
          </ul>
        </>
      )}
      {merge.warning !== undefined && <p class="warning">{merge.warning}</p>}
    </>
  );
}

/** Read by the live script from the answer of a check, then shown over the page. */
function CheckDialog({ merge }: { merge: WeightMerge }) {
  const s = text().import.bodyweights;
  return (
    <dialog
      id={CHECK_DIALOG}
      class="dialog"
      aria-labelledby="import-check-title"
    >
      <h2 id="import-check-title">{s.title}</h2>
      <MergeLists merge={merge} />
      <div class="dialog-actions">
        <button type="button" class="quiet" data-action="cancel">
          {s.cancel}
        </button>
        <button type="button" data-action="confirm">
          {s.confirm}
        </button>
      </div>
    </dialog>
  );
}

export const CHECK_DIALOG = "import-check";

/** What the last form sent did, shown in its own card. */
export interface ImportResult {
  readonly form: "workouts" | "reference";
  readonly ok: boolean;
  readonly message: string;
  /** Problems after a failure; names to map after a successful workout import. */
  readonly details?: readonly string[];
  /** Introduces `details` when `message` does not. */
  readonly detailsTitle?: string;
  /** Body weights of a reference load, merged or waiting for confirmation. */
  readonly merge?: WeightMerge;
  /** Weights would be replaced: the form shows the box that confirms it. */
  readonly askReplace?: boolean;
  /** Sets with a ranking mark whose values changed, each with its day page. */
  readonly toCheck?: readonly {
    readonly text: string;
    readonly href: string;
  }[];
}

function Outcome({ result }: { result: ImportResult }) {
  return (
    <div
      class={result.ok ? "notice" : "error"}
      role={result.ok ? "status" : "alert"}
      id={result.ok ? undefined : ERROR_ID}
    >
      <p>{result.message}</p>
      {result.details !== undefined && result.details.length > 0 && (
        <>
          {result.detailsTitle !== undefined && <p>{result.detailsTitle}</p>}
          <ul>
            {result.details.map((line) => (
              <li>{line}</li>
            ))}
          </ul>
        </>
      )}
      {result.merge !== undefined && <MergeLists merge={result.merge} />}
      {result.toCheck !== undefined && result.toCheck.length > 0 && (
        <>
          <p>{text().import.toCheck}</p>
          <ul>
            {result.toCheck.map((line) => (
              <li>
                <a href={line.href}>{line.text}</a>
              </li>
            ))}
          </ul>
        </>
      )}
      {result.ok && result.form === "workouts" && (
        <p>
          <a href="/">{text().import.seeRanking}</a>
        </p>
      )}
    </div>
  );
}

// Each form sends to its own card, so the answer opens scrolled to it (FormCard).
const WORKOUTS_CARD = "workouts-card";
const REFERENCE_CARD = "reference-card";

/** Two forms: the sessions exported by Hevy, and the reference files of the instance. */
export function ImportPage({
  result,
  check,
}: {
  result?: ImportResult;
  /** The answer of a check-only request: what the reference files would change. */
  check?: WeightMerge;
}) {
  const s = text().import;
  const shown = (form: ImportResult["form"]) =>
    result?.form === form ? <Outcome result={result} /> : null;
  return (
    <Layout title={`${s.title} · ${text().appName}`} nav="import">
      <h1>{s.title}</h1>
      <div class="import-grid">
        <FormCard id={WORKOUTS_CARD}>
          <h2>{s.workouts.title}</h2>
          <p class="muted">{s.workouts.help}</p>
          <form
            method="post"
            action={`/import/workouts#${WORKOUTS_CARD}`}
            enctype="multipart/form-data"
            data-swap=""
          >
            <label for="workouts">{s.workouts.file}</label>
            <input
              id="workouts"
              name="file"
              type="file"
              accept=".csv,text/csv"
              required
            />
            <button type="submit" data-busy={s.busy}>
              {s.workouts.submit}
            </button>
          </form>
          {shown("workouts")}
        </FormCard>
        <FormCard id={REFERENCE_CARD}>
          <h2>{s.reference.title}</h2>
          <p class="muted">{s.reference.help}</p>
          <form
            method="post"
            action={`/import/reference#${REFERENCE_CARD}`}
            enctype="multipart/form-data"
            data-swap=""
            data-check=""
          >
            <label for="reference">{s.reference.files}</label>
            <input
              id="reference"
              name="files"
              type="file"
              accept=".csv,.json,text/csv,application/json"
              multiple
              required
            />
            {result?.askReplace === true && (
              <label class="check">
                <input type="checkbox" name="confirm" value="1" />
                {s.bodyweights.replace}
              </label>
            )}
            <button type="submit" data-busy={s.busy}>
              {s.reference.submit}
            </button>
          </form>
          {shown("reference")}
        </FormCard>
      </div>
      {check !== undefined && needsConfirmation(check) && (
        <CheckDialog merge={check} />
      )}
      {/* The check first, so it runs before the background sending of swap.js. */}
      <script type="module" src="/static/import.js"></script>
      {/* Sends the forms in the background instead of reloading the page. */}
      <script type="module" src="/static/swap.js"></script>
    </Layout>
  );
}
