import { strings } from "../strings.ts";
import { ERROR_ID } from "./fields.ts";
import { FormCard, Layout } from "./layout.tsx";

/** What the last form sent did, shown in its own card. */
export interface ImportResult {
  readonly form: "workouts" | "reference";
  readonly ok: boolean;
  readonly message: string;
  /** Problems after a failure; names to map after a successful workout import. */
  readonly details?: readonly string[];
  /** Introduces `details` when `message` does not. */
  readonly detailsTitle?: string;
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
      {result.ok && result.form === "workouts" && (
        <p>
          <a href="/">{strings.import.seeRanking}</a>
        </p>
      )}
    </div>
  );
}

// Each form sends to its own card, so the answer opens scrolled to it (FormCard).
const WORKOUTS_CARD = "workouts-card";
const REFERENCE_CARD = "reference-card";

/** Two forms: the sessions exported by Hevy, and the reference files of the instance. */
export function ImportPage({ result }: { result?: ImportResult }) {
  const s = strings.import;
  const shown = (form: ImportResult["form"]) =>
    result?.form === form ? <Outcome result={result} /> : null;
  return (
    <Layout title={`${s.title} · ${strings.appName}`} nav="import">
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
            <button type="submit" data-busy={s.busy}>
              {s.reference.submit}
            </button>
          </form>
          {shown("reference")}
        </FormCard>
      </div>
      {/* Sends the forms in the background instead of reloading the page. */}
      <script type="module" src="/static/swap.js"></script>
    </Layout>
  );
}
