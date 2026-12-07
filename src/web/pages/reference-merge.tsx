import { cellPlace, sameCells, type Cells } from "../../reference/cells.ts";
import { FILES } from "../../reference/enums.ts";
import {
  mergeLines,
  type BlockLine,
  type Merge,
  type MergeChange,
  type Row,
  type Side,
} from "../../reference/merge.ts";
import { text } from "../language.ts";
import { linePreset, lineName, pickName } from "../reference-merge.ts";
import {
  MergeLists,
  needsConfirmation,
  REFERENCE_CARD,
  type WeightMerge,
} from "./import.tsx";
import { Layout } from "./layout.tsx";

/** Read by the import script, which shows it in a window over the page. */
export const MERGE_ID = "import-merge";

/** The fields of a form sent back, to keep the switches as they were. */
type Sent = ReadonlyMap<string, string> | undefined;

const strings = () => text().import.merge;

const shown = (value: string | null | undefined) =>
  value === null || value === undefined || value === ""
    ? strings().empty
    : value;

/** « muscle = Pecs, … »: a row or a line, its key left out when it names the line. */
function cellsShown(cells: Cells | Row) {
  if (cells === undefined) return strings().noRow;
  return [...cells]
    .map(([id, value]) => {
      const place = cellPlace(id);
      const name = place.field || place.rowKey2 || place.rowKey;
      return `${name} = ${shown(value)}`;
    })
    .join(", ");
}

/** « Bench press · muscle »: where a change sits in its file. */
function place(change: MergeChange) {
  if (change.kind === "block") return "";
  const id = change.kind === "cell" ? change.cell : change.row;
  return id.split("\u0000").filter(Boolean).join(" · ");
}

function Choice({
  name,
  value,
  checked,
  required,
  children,
}: {
  name: string;
  value: string;
  checked: boolean;
  required: boolean;
  children: unknown;
}) {
  return (
    <label class="merge-choice">
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        required={required}
        data-mode={value}
      />
      <span>{children}</span>
    </label>
  );
}

/** The side a change starts on: the one sent back, else its automatic result. */
function startSide(change: MergeChange, sent: Sent): string | undefined {
  if (sent !== undefined) return sent.get(pickName(change.id));
  if (change.outcome === "file") return "file";
  if (change.outcome === "yours") return "yours";
  return undefined;
}

function Line({
  change,
  line,
  sent,
  missing,
}: {
  change: MergeChange;
  line: BlockLine;
  sent: Sent;
  missing: ReadonlySet<string>;
}) {
  const s = strings();
  const name = lineName(change.id, line.id);
  const preset = linePreset(line);
  const start = sent === undefined ? preset : sent.get(name);
  const flagged = missing.has(`${change.id}|${line.id}`);
  const { yours, theirs } = line;
  const required = line.required ? { "data-required": "" } : {};
  if (yours !== undefined && theirs !== undefined && sameCells(yours, theirs)) {
    // Both sides hold the same line: nothing to pick.
    return (
      <li class="merge-line">
        <input type="hidden" name={name} value="file" />
        <span>{cellsShown(theirs)}</span>{" "}
        <span class="muted">({s.identical})</span>
      </li>
    );
  }
  if (yours === undefined || theirs === undefined) {
    const side: Side = yours === undefined ? "file" : "yours";
    return (
      <li class={flagged ? "merge-line missing" : "merge-line"}>
        <label class="merge-choice">
          <input
            type="checkbox"
            name={name}
            value={side}
            checked={start === side}
            {...required}
          />
          <span>
            {s.keep} ({side === "file" ? s.file : s.yours}) :{" "}
            {cellsShown(side === "file" ? theirs : yours)}
          </span>
        </label>
      </li>
    );
  }
  return (
    <li class={flagged ? "merge-line missing" : "merge-line"}>
      {(["file", "yours"] as const).map((side) => (
        <label class="merge-choice">
          <input
            type="radio"
            name={name}
            value={side}
            checked={start === side}
            {...required}
          />
          <span>
            {side === "file" ? s.file : s.yours} :{" "}
            {cellsShown(side === "file" ? theirs : yours)}
          </span>
        </label>
      ))}
    </li>
  );
}

function Change({
  change,
  sent,
  missing,
}: {
  change: MergeChange;
  sent: Sent;
  missing: ReadonlySet<string>;
}) {
  const s = strings();
  const name = pickName(change.id);
  const start = startSide(change, sent);
  const conflict = change.outcome === "conflict";
  const flagged = missing.has(change.id);
  const classes = ["merge-change", flagged && "missing"]
    .filter(Boolean)
    .join(" ");

  if (change.kind !== "block") {
    const value = (side: "last" | "yours" | "theirs") =>
      change.kind === "cell" ? shown(change[side]) : cellsShown(change[side]);
    if (change.outcome === "same") {
      return (
        <li class={classes}>
          <p class="merge-place">{place(change)}</p>
          <p class="muted">{s.same(value("yours"))}</p>
        </li>
      );
    }
    return (
      <li class={classes}>
        <p class="merge-place">{place(change)}</p>
        {conflict && <p class="merge-conflict">{s.conflict}</p>}
        <Choice
          name={name}
          value="file"
          checked={start === "file"}
          required={conflict}
        >
          {s.file} : <code>{value("theirs")}</code>
        </Choice>
        <Choice
          name={name}
          value="yours"
          checked={start === "yours"}
          required={conflict}
        >
          {s.yours} : <code>{value("yours")}</code>
        </Choice>
        <p class="muted small">{s.last(value("last"))}</p>
      </li>
    );
  }

  const lines = mergeLines(change);
  return (
    <li class={classes} data-block="">
      {change.files.length > 1 && (
        <p class="merge-place">{s.thresholdsAnchors}</p>
      )}
      {conflict && <p class="merge-conflict">{s.conflict}</p>}
      {conflict && <p class="muted small">{s.blockHint}</p>}
      <Choice
        name={name}
        value="file"
        checked={start === "file"}
        required={conflict}
      >
        {s.file}
      </Choice>
      <Choice
        name={name}
        value="yours"
        checked={start === "yours"}
        required={conflict}
      >
        {s.yours}
      </Choice>
      {lines !== undefined && (
        <>
          <Choice
            name={name}
            value="lines"
            checked={start === "lines"}
            required={conflict}
          >
            {s.lines}
          </Choice>
          <fieldset class="merge-lines" data-lines="">
            <legend class="visually-hidden">{s.lines}</legend>
            <ul>
              {lines.map((line) => (
                <Line
                  change={change}
                  line={line}
                  sent={sent}
                  missing={missing}
                />
              ))}
            </ul>
          </fieldset>
        </>
      )}
    </li>
  );
}

/** The changes of each file, in the order of the tiles. */
function byFile(merge: Merge) {
  const groups = new Map<string, MergeChange[]>();
  for (const change of merge.changes) {
    const file =
      change.kind === "block" ? (change.files[0] ?? "") : change.file;
    groups.set(file, [...(groups.get(file) ?? []), change]);
  }
  const order: string[] = Object.values(FILES);
  return [...groups].sort(([a], [b]) => order.indexOf(a) - order.indexOf(b));
}

/**
 * The merge window's content, a page of its own without the script: every change with
 * its switch, the weights replaced, then the files sent again with « Appliquer ».
 */
export function ReferenceMergePage({
  merge,
  texts,
  unknown,
  weights,
  sent,
  unresolved = [],
}: {
  merge: Merge;
  /** The files sent, by name, sent back as they are. */
  texts: ReadonlyMap<string, string>;
  /** Names sent that are no reference file, reported after « Appliquer ». */
  unknown: readonly string[];
  weights: WeightMerge;
  /** The fields of the form sent back, when the page comes again. */
  sent?: ReadonlyMap<string, string>;
  unresolved?: readonly string[];
}) {
  const s = strings();
  const missing = new Set(unresolved);
  return (
    <Layout title={`${s.title} · ${text().appName}`} nav="import">
      <div id={MERGE_ID} class="merge">
        <h1>{s.title}</h1>
        <p class="muted">{s.intro}</p>
        {missing.size > 0 && (
          <p class="error" role="alert">
            {s.missing}
          </p>
        )}
        <form method="post" action={`/data/reference#${REFERENCE_CARD}`}>
          <input type="hidden" name="merge" value="1" />
          <input type="hidden" name="confirm" value="1" />
          {[...texts].map(([name, value]) => (
            <input type="hidden" name={`file:${name}`} value={value} />
          ))}
          {unknown.map((name) => (
            <input type="hidden" name="unknown" value={name} />
          ))}
          {byFile(merge).map(([file, changes]) => (
            <section class="merge-file">
              <h2>
                <code>{file}</code>
              </h2>
              <ul class="merge-changes">
                {changes.map((change) => (
                  <Change change={change} sent={sent} missing={missing} />
                ))}
              </ul>
            </section>
          ))}
          {needsConfirmation(weights) && (
            <section class="merge-file">
              <h2>{s.weights}</h2>
              <MergeLists merge={weights} />
            </section>
          )}
          <div class="mark-actions">
            <a
              class="button quiet"
              href={`/data#${REFERENCE_CARD}`}
              data-action="cancel"
            >
              {s.cancel}
            </a>
            <button type="submit" class="button" data-busy={s.busy}>
              {s.apply}
            </button>
          </div>
        </form>
      </div>
    </Layout>
  );
}
