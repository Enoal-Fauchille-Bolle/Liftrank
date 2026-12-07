import type { ReplacedBodyweight } from "../../db/bodyweights.ts";
import type { RemovableFile } from "../../db/reference.ts";
import type { DatedBodyweight } from "../../ranking/index.ts";
import {
  FILES,
  REQUIRED_FILES,
  type StoredFile,
} from "../../reference/enums.ts";
import type { ReferenceParts } from "../../reference/types.ts";
import { BODYWEIGHT_CARD } from "./bodyweights.tsx";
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

export function MergeLists({ merge }: { merge: WeightMerge }) {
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

/** What one reference file of the last load became. */
export type FileOutcome =
  | {
      readonly state: "updated";
      readonly detail: string;
      /** The screen to edit it, after a merge conflict that took one side whole. */
      readonly edit?: string;
    }
  | { readonly state: "refused"; readonly problems: readonly string[] };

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
  /** Each reference file sent, by name, in the order of the tiles. */
  readonly files?: ReadonlyMap<string, FileOutcome>;
}

type PartKey = keyof typeof FILES;

/** The rows each saved file holds, as its tile counts them. */
export function savedCounts(
  parts: ReferenceParts,
): ReadonlyMap<StoredFile, number> {
  const counts = new Map<StoredFile, number>();
  if (parts.exercises) counts.set(FILES.exercises, parts.exercises.size);
  if (parts.exerciseNames) {
    counts.set(FILES.exerciseNames, parts.exerciseNames.length);
  }
  if (parts.loadRules) counts.set(FILES.loadRules, parts.loadRules.length);
  if (parts.emptyWeights) {
    counts.set(FILES.emptyWeights, parts.emptyWeights.size);
  }
  if (parts.standards) counts.set(FILES.standards, parts.standards.size);
  if (parts.percentileAnchors) {
    counts.set(FILES.percentileAnchors, parts.percentileAnchors.length);
  }
  if (parts.scale) {
    const { scale } = parts.scale;
    counts.set(
      FILES.scale,
      scale.basis === "percentile"
        ? scale.ranks.length
        : scale.levels.reduce((n, l) => n + l.divisions.length, 0) + 1,
    );
  }
  return counts;
}

/** How many rows a file holds, in words: "48 exercises". */
export function countText(file: string, n: number): string {
  const parts = text().import.reference.parts;
  const key = TILES.find((t) => t.file === file)?.key;
  return key === undefined || key === "profile" ? "" : parts[key].count(n);
}

const required: ReadonlySet<string> = new Set(REQUIRED_FILES);

export const downloadPath = (file: string) => `/data/reference/${file}`;

/**
 * Whether a file has data that a later load would accept. Without any standard,
 * neither the thresholds nor the anchors can be loaded back.
 */
export function isDownloadable(
  file: string,
  saved: ReadonlyMap<StoredFile, number>,
  hasWeights: boolean,
): boolean {
  if (file === FILES.profile) return hasWeights;
  const rows = (f: StoredFile) => (saved.get(f) ?? 0) > 0;
  if (file === FILES.percentileAnchors && !rows(FILES.standards)) return false;
  return rows(file as StoredFile);
}

/** The list of exercises; each of its forms comes back to it. */
export const EXERCISES_PATH = "/data/exercises";
export const EXERCISE_NAMES_PATH = "/data/exercise-names";
export const LOAD_RULES_PATH = "/data/load-rules";
export const EMPTY_WEIGHTS_PATH = "/data/empty-weights";
export const STANDARDS_PATH = "/data/standards";
export const PERCENTILES_PATH = "/data/percentiles";
export const SCALE_PATH = "/data/scale";

/** The screens of "Edit", for the files that have one so far. */
const EDIT_PATHS: Partial<Record<PartKey, string>> = {
  exercises: EXERCISES_PATH,
  exerciseNames: EXERCISE_NAMES_PATH,
  loadRules: LOAD_RULES_PATH,
  emptyWeights: EMPTY_WEIGHTS_PATH,
  standards: STANDARDS_PATH,
  percentileAnchors: PERCENTILES_PATH,
  scale: SCALE_PATH,
};

/** The "Edit" screen of a reference file, by file name. */
export function editPath(file: string): string | undefined {
  const key = (Object.keys(FILES) as PartKey[]).find((k) => FILES[k] === file);
  return key === undefined ? undefined : EDIT_PATHS[key];
}

/** One tile per file, in this order; `icon` is the path of a 24 × 24 drawing. */
const TILES: readonly { key: PartKey; file: string; icon: string }[] = [
  {
    key: "exercises",
    file: FILES.exercises,
    icon: "M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12",
  },
  {
    key: "exerciseNames",
    file: FILES.exerciseNames,
    icon: "M4 7h10M4 12h7M4 17h10M15 14l3 3 3-3M18 17V7",
  },
  {
    key: "loadRules",
    file: FILES.loadRules,
    icon: "M5 4h14v16H5zM8 8h8M8 12h8M8 16h5",
  },
  {
    key: "emptyWeights",
    file: FILES.emptyWeights,
    icon: "M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16M12 10a2 2 0 1 0 0 4a2 2 0 1 0 0-4",
  },
  {
    key: "standards",
    file: FILES.standards,
    icon: "M4 20h16M6 20v-5M10 20V10M14 20v-8M18 20V5",
  },
  {
    key: "percentileAnchors",
    file: FILES.percentileAnchors,
    icon: "M4 18c4-1 6-12 8-12s4 11 8 12M4 21h16",
  },
  {
    key: "scale",
    file: FILES.scale,
    icon: "M12 3l3 6 6 .9-4.5 4.3 1 6.3L12 17.6 6.5 20.5l1-6.3L3 9.9 9 9z",
  },
  {
    key: "profile",
    file: FILES.profile,
    icon: "M12 4a4 4 0 1 0 0 8a4 4 0 1 0 0-8M4 21c0-4 4-6 8-6s8 2 8 6",
  },
];

const PAIR: Readonly<Record<string, string>> = {
  [FILES.standards]: FILES.percentileAnchors,
  [FILES.percentileAnchors]: FILES.standards,
};

const REMOVABLE: ReadonlySet<string> = new Set<RemovableFile>([
  FILES.exerciseNames,
  FILES.standards,
  FILES.percentileAnchors,
]);

export const isRemovable = (file: string): file is RemovableFile =>
  REMOVABLE.has(file);

function Icon({ d, size = 22 }: { d: string; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path d={d}></path>
    </svg>
  );
}

const CROSS = "M6 6l12 12M18 6L6 18";
const UPLOAD = "M12 15V4M8 8l4-4 4 4M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4";

/** The ✕ that takes a picked file out; shown by the live script. */
function TakeOut({
  label,
  file,
  hidden = true,
}: {
  label: string;
  file?: string;
  hidden?: boolean;
}) {
  return (
    <button
      type="button"
      class="icon-button"
      aria-label={label}
      data-take-out={file ?? ""}
      hidden={hidden}
    >
      <Icon d={CROSS} size={18} />
    </button>
  );
}

function Tile({
  tile,
  count,
  outcome,
  downloadable,
}: {
  tile: (typeof TILES)[number];
  count: number | undefined;
  downloadable: boolean;
  outcome: FileOutcome | undefined;
}) {
  const s = text().import.reference;
  const { file, key } = tile;
  const loaded = count !== undefined;
  const isRequired = required.has(file);
  const state =
    outcome?.state ?? (loaded ? "loaded" : isRequired ? "missing" : "empty");
  const status =
    outcome?.state === "updated"
      ? outcome.detail
      : outcome?.state === "refused"
        ? loaded
          ? s.refusedKept
          : s.refusedNone
        : loaded
          ? countText(file, count)
          : key === "profile"
            ? ""
            : isRequired
              ? s.missing
              : s.notLoaded;
  const pair = PAIR[file];
  const note =
    key === "profile"
      ? s.profileNote
      : pair === undefined
        ? undefined
        : s.pairNote(pair);
  return (
    <li class={`slot ${state}`} data-file={file}>
      <div class="slot-top">
        <span class="slot-icon">
          <Icon d={tile.icon} />
        </span>
        {/* Hidden by the live script while the file is picked, like the status. */}
        {state === "loaded" && (
          <span class="badge ok" aria-hidden="true" data-status>
            ✓
          </span>
        )}
        {state === "updated" && (
          <span class="badge ok" data-status>
            {s.updated}
          </span>
        )}
        {state === "refused" && (
          <span class="badge bad" data-status>
            {s.refused}
          </span>
        )}
        <span class="badge new" data-picked hidden>
          {s.picked}
        </span>
      </div>
      <h3 class="slot-title">{s.parts[key].title}</h3>
      <code>{file}</code>
      {status !== "" && (
        <p class="slot-state" data-status>
          {status}
        </p>
      )}
      {outcome?.state === "refused" && outcome.problems[0] !== undefined && (
        <p class="slot-problem" data-status>
          {outcome.problems[0]}
        </p>
      )}
      <p class="slot-state" data-waiting hidden>
        {s.waiting}
      </p>
      {note !== undefined && <p class="slot-note">{note}</p>}
      <div class="slot-foot">
        <span class="slot-tag">{isRequired ? s.required : s.optional}</span>
        {EDIT_PATHS[key] !== undefined && (
          <a class="button quiet small" href={EDIT_PATHS[key]} data-status>
            {text().import.edit.modify}
          </a>
        )}
        {key === "profile" && (
          <a
            class="button quiet small"
            href={`/settings#${BODYWEIGHT_CARD}`}
            data-status
          >
            {s.settings}
          </a>
        )}
        {downloadable && (
          <a
            class="button quiet small"
            href={downloadPath(file)}
            download={file}
            data-status
          >
            {s.download}
          </a>
        )}
        {loaded && isRemovable(file) && (
          <form
            method="post"
            action={`/data/reference/remove#${REFERENCE_CARD}`}
            data-swap=""
            data-status
          >
            <input type="hidden" name="file" value={file} />
            <button type="submit" class="quiet small">
              {s.remove}
            </button>
          </form>
        )}
        <TakeOut label={s.takeOut(file)} file={file} />
      </div>
    </li>
  );
}

function ReferenceOutcome({ result }: { result: ImportResult }) {
  const s = text().import.reference;
  const files = [...(result.files ?? [])];
  return (
    <div
      class={result.ok ? "notice" : "error"}
      role={result.ok ? "status" : "alert"}
      id={result.ok ? undefined : ERROR_ID}
    >
      <p>{result.message}</p>
      {files.length > 0 && (
        <ul class="outcome">
          {files.map(([file, outcome]) =>
            outcome.state === "updated" ? (
              <li class="ok-line">
                ✓ {s.fileLoaded(file, outcome.detail)}
                {outcome.edit !== undefined && (
                  <>
                    {" "}
                    <a
                      class="button quiet small"
                      href={outcome.edit}
                      aria-label={s.editAfter(file)}
                    >
                      {text().import.edit.modify}
                    </a>
                  </>
                )}
              </li>
            ) : (
              <li class="bad-line">
                ✗ {file}
                <ul>
                  {outcome.problems.map((problem) => (
                    <li>{problem}</li>
                  ))}
                </ul>
              </li>
            ),
          )}
        </ul>
      )}
      {result.details !== undefined && result.details.length > 0 && (
        <ul>
          {result.details.map((line) => (
            <li>{line}</li>
          ))}
        </ul>
      )}
      {result.merge !== undefined && <MergeLists merge={result.merge} />}
    </div>
  );
}

function Outcome({ result }: { result: ImportResult }) {
  if (result.form === "reference") return <ReferenceOutcome result={result} />;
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
      {result.ok && (
        <p>
          <a href="/">{text().import.seeRanking}</a>
        </p>
      )}
    </div>
  );
}

/** Asks before removing a file; the thresholds and the anchors go together. */
function ConfirmRemove({ file }: { file: RemovableFile }) {
  const s = text().import.reference;
  const names = file === FILES.exerciseNames;
  return (
    <div class="notice" role="alert" id={ERROR_ID}>
      <p>{names ? s.confirmNames : s.confirmPair}</p>
      <form
        method="post"
        action={`/data/reference/remove#${REFERENCE_CARD}`}
        data-swap=""
      >
        <input type="hidden" name="file" value={file} />
        <input type="hidden" name="confirm" value="1" />
        <div class="row-actions">
          <a class="button quiet" href={`/data#${REFERENCE_CARD}`} data-swap="">
            {s.cancel}
          </a>
          <button type="submit">
            {names ? s.confirmRemoveOne : s.confirmRemove}
          </button>
        </div>
      </form>
    </div>
  );
}

// Each form sends to its own card, so the answer opens scrolled to it (FormCard).
const WORKOUTS_CARD = "workouts-card";
export const REFERENCE_CARD = "reference-card";

/**
 * Two cards: the sessions exported by Hevy, and the reference files of the instance,
 * one tile per file above the form that sends them.
 */
export function ImportPage({
  saved,
  hasWeights,
  result,
  check,
  confirmRemove,
}: {
  /** The rows of each loaded reference file. */
  saved: ReadonlyMap<StoredFile, number>;
  /** Whether any dated body weight is saved. */
  hasWeights: boolean;
  result?: ImportResult;
  /** The answer of a check-only request: what the reference files would change. */
  check?: WeightMerge;
  /** A removal waiting for confirmation. */
  confirmRemove?: RemovableFile;
}) {
  const s = text().import;
  const r = s.reference;
  const shown = (form: ImportResult["form"]) =>
    result?.form === form ? <Outcome result={result} /> : null;
  const outcomes = result?.form === "reference" ? result.files : undefined;
  return (
    <Layout title={`${s.title} · ${text().appName}`} nav="import">
      <h1>{s.title}</h1>
      <div class="import-grid">
        <FormCard id={WORKOUTS_CARD}>
          <h2>{s.workouts.title}</h2>
          <p class="muted">{s.workouts.help}</p>
          <form
            method="post"
            action={`/data/workouts#${WORKOUTS_CARD}`}
            enctype="multipart/form-data"
            data-swap=""
            data-pick="one"
          >
            <div class="drop" data-drop="">
              <Icon d={UPLOAD} size={32} />
              <p>
                <strong>{s.workouts.drop}</strong>
                <br />
                <span class="muted">{s.workouts.dropHint}</span>
              </p>
              <button type="button" class="quiet small pick" data-choose="">
                {s.workouts.choose}
              </button>
              <label for="workouts" class="pick-fallback">
                {s.workouts.file}
              </label>
              <input
                id="workouts"
                name="file"
                type="file"
                accept=".csv,text/csv"
                required
              />
            </div>
            {/* The picked file, named by the live script, with its ✕. */}
            <p
              class="picked-file"
              data-picked-file={s.workouts.takeOut("{name}")}
              hidden
            >
              <code></code>
              <TakeOut label="" file="*" hidden={false} />
            </p>
            <button type="submit" data-busy={s.busy}>
              {s.workouts.submit}
            </button>
          </form>
          {shown("workouts")}
        </FormCard>
        <FormCard id={REFERENCE_CARD}>
          <h2>{r.title}</h2>
          <p class="muted">{r.help}</p>
          <ul class="slots">
            {TILES.map((tile) => (
              <Tile
                tile={tile}
                count={saved.get(tile.file as StoredFile)}
                outcome={outcomes?.get(tile.file)}
                downloadable={isDownloadable(tile.file, saved, hasWeights)}
              />
            ))}
          </ul>
          {confirmRemove !== undefined && (
            <ConfirmRemove file={confirmRemove} />
          )}
          {shown("reference")}
          <form
            method="post"
            action={`/data/reference#${REFERENCE_CARD}`}
            enctype="multipart/form-data"
            data-swap=""
            data-check=""
            data-pick=""
          >
            <div class="drop" data-drop="">
              <Icon d={UPLOAD} size={32} />
              <p>
                <strong>{r.drop}</strong>
                <br />
                <span class="muted">{r.dropHint}</span>
              </p>
              <button type="button" class="quiet small pick" data-choose="">
                {r.choose}
              </button>
              <label for="reference" class="pick-fallback">
                {r.files}
              </label>
              <input
                id="reference"
                name="files"
                type="file"
                accept=".csv,.json,text/csv,application/json"
                multiple
                required
              />
            </div>
            <p class="drop-warn" data-unknown={r.unknownPicked} hidden>
              <span></span>
              <TakeOut label={r.dismiss} hidden={false} />
            </p>
            {result?.askReplace === true && (
              <label class="check">
                <input type="checkbox" name="confirm" value="1" />
                {s.bodyweights.replace}
              </label>
            )}
            <button
              type="submit"
              data-busy={s.busy}
              data-one={r.submitOne}
              data-many={r.submitMany}
            >
              {r.submit}
            </button>
          </form>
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
