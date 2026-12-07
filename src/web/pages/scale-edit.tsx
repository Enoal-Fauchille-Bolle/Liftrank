import type { PercentileScale, RankScale } from "../../ranking/index.ts";
import type { RankEmblem } from "../../reference/types.ts";
import { text } from "../language.ts";
import {
  AT_TOP,
  emblemOf,
  listOrder,
  NEW_FAMILY,
  NO_CEILING,
  OTHER_CEILING,
  OTHER_COLOR,
  scaleColors,
  scaleFamilies,
  shareTotal,
  type RankHolder,
  type RankProblem,
  type RankTyped,
  type ScalePart,
  type StartTyped,
  type SwitchTyped,
  TOP_ZONE,
  topRank,
  zoneOf,
  zonesOf,
} from "../scale-form.ts";
import { numberText } from "../standard-form.ts";
import { dotCount, Emblem, NEUTRAL } from "./emblem.tsx";
import { ERROR_ID, fieldAria } from "./fields.ts";
import { PERCENTILES_PATH, REFERENCE_CARD, SCALE_PATH } from "./import.tsx";
import { EditTop, FormCard, Layout } from "./layout.tsx";

/** « Partir de zéro »: the type of the new scale and its first ranks. */
export const SCALE_START_PATH = `${SCALE_PATH}/start`;
/** « Changer de type »: percentiles to levels, or back. */
export const SCALE_SWITCH_PATH = `${SCALE_PATH}/switch`;

export const rankEditPath = (name: string) =>
  `${SCALE_PATH}/edit?name=${encodeURIComponent(name)}`;

const strings = () => text().import.edit;

const HEX = /^#[0-9a-fA-F]{6}$/;

/** « 4 % », « 2,5 % »: a share as typed, in the language of the page. */
const percentText = (value: number) =>
  strings().scale.percent(numberText(value));

/** The ceiling's pick list as typed: a level's percentile, « none » or « other ». */
export interface CeilingTyped {
  readonly choice: string;
  readonly other: string;
}

/** The pick list of a saved ceiling: its level when one has that percentile. */
export function ceilingTyped(
  ceiling: number | null,
  anchors: readonly number[],
): CeilingTyped {
  if (ceiling === null) return { choice: NO_CEILING, other: "" };
  if (anchors.slice(1).includes(ceiling)) {
    return { choice: String(ceiling), other: "" };
  }
  return { choice: OTHER_CEILING, other: numberText(ceiling) };
}

function Message({
  notice,
  problem,
}: {
  notice?: string | undefined;
  problem?: string | undefined;
}) {
  if (problem !== undefined) {
    return (
      <p class="error" role="alert" id={ERROR_ID}>
        {problem}
      </p>
    );
  }
  return notice === undefined ? null : (
    <p class="notice" role="status">
      {notice}
    </p>
  );
}

/** « Plafond » of a percentile scale: a pick list with its own « Enregistrer ». */
function CeilingForm({
  typed,
  anchors,
  problem,
}: {
  typed: CeilingTyped;
  anchors: readonly number[];
  problem?: RankProblem | undefined;
}) {
  const s = strings();
  const f = s.scale;
  const invalid = problem?.field === "ceiling";
  return (
    <FormCard id="ceiling" className="edit-card">
      <form
        method="post"
        action={`${SCALE_PATH}#ceiling`}
        class="edit-form"
        data-swap=""
      >
        <input type="hidden" name="intent" value="ceiling" />
        <label for="scale-ceiling">{f.ceiling}</label>
        <p class="hint" id="scale-ceiling-hint">
          {f.ceilingHint}
        </p>
        <select
          id="scale-ceiling"
          name="ceiling"
          {...fieldAria(invalid, "scale-ceiling-hint")}
        >
          <option value={NO_CEILING} selected={typed.choice === NO_CEILING}>
            {f.noCeiling}
          </option>
          {anchors.slice(1).map((p, i) => (
            <option value={String(p)} selected={typed.choice === String(p)}>
              {f.levelCeiling(i + 1, numberText(p))}
            </option>
          ))}
          <option
            value={OTHER_CEILING}
            selected={typed.choice === OTHER_CEILING}
          >
            {f.otherCeiling}
          </option>
        </select>
        {/* Shown by the style while « Autre valeur » is picked. */}
        <div class="other-ceiling">
          <label for="scale-other-ceiling">{f.otherCeilingLabel}</label>
          <input
            id="scale-other-ceiling"
            name="otherCeiling"
            inputmode="decimal"
            value={typed.other}
            {...fieldAria(invalid)}
          />
        </div>
        <div class="edit-actions">
          <button type="submit" data-busy={s.busy}>
            {s.save}
          </button>
        </div>
      </form>
    </FormCard>
  );
}

/** One line of the list: the emblem, the name, its share and family, then « ↑ » « ↓ ». */
function RankLine({
  part,
  name,
  first,
  last,
  fixed = false,
}: {
  part: ScalePart;
  name: string;
  first: boolean;
  last: boolean;
  /** The top rank of a level scale, which does not move. */
  fixed?: boolean;
}) {
  const f = strings().scale;
  const emblem = emblemOf(part, name);
  const share =
    part.scale.basis === "percentile"
      ? part.scale.ranks.find((r) => r.name === name)?.share
      : undefined;
  const details = [
    share === undefined ? undefined : percentText(share),
    emblem.family ?? undefined,
  ].filter((d) => d !== undefined);
  return (
    // The id follows the rank when it moves, so its button keeps the focus.
    <li id={`rank-${encodeURIComponent(name)}`}>
      <a href={rankEditPath(name)} class="rank-line">
        <Emblem rank={name} emblem={emblem} size={36} />
        <span>
          <strong>{name}</strong>
          {details.length > 0 && (
            <span class="muted">{details.join(" · ")}</span>
          )}
        </span>
      </a>
      {!fixed && (
        <form method="post" action={SCALE_PATH} data-swap="">
          <input type="hidden" name="name" value={name} />
          <button
            type="submit"
            class="quiet small"
            name="intent"
            value="up"
            aria-label={f.up(name)}
            disabled={first}
          >
            ↑
          </button>
          <button
            type="submit"
            class="quiet small"
            name="intent"
            value="down"
            aria-label={f.down(name)}
            disabled={last}
          >
            ↓
          </button>
        </form>
      )}
    </li>
  );
}

/** « Changer de type », under the list. */
function SwitchLink() {
  return (
    <p class="scale-switch">
      <a class="button quiet" href={SCALE_SWITCH_PATH}>
        {strings().scale.switch.button}
      </a>
    </p>
  );
}

/** The share total, and what the ranking does when it is not 100. */
function Total({ scale }: { scale: PercentileScale }) {
  const total = shareTotal(scale);
  const shown = Math.round(total * 100) / 100;
  const exact = Math.abs(total - 100) < 1e-9;
  return <p class="hint">{strings().scale.total(numberText(shown), exact)}</p>;
}

/**
 * « Échelle des rangs »: the ceiling of a percentile scale, then the ranks from the
 * highest, each opening its form, with « ↑ » « ↓ » moving it on the ladder in place.
 */
export function ScalePage({
  part,
  anchors,
  ceiling,
  notice,
  problem,
}: {
  part: ScalePart | undefined;
  /** The level percentiles, « Zéro » first, offered as ceilings. */
  anchors: readonly number[];
  ceiling?: CeilingTyped | undefined;
  notice?: string | undefined;
  problem?: RankProblem | undefined;
}) {
  const s = strings();
  const f = s.scale;
  const scale = part?.scale;
  const percentile = scale?.basis === "percentile" ? scale : undefined;
  // The lines below the top rank, highest first: ends of this list have no arrow.
  const moving = scale === undefined ? [] : zonesOf(scale).flat().reverse();
  const line = (p: ScalePart, name: string) => (
    <RankLine
      part={p}
      name={name}
      first={moving[0] === name}
      last={moving.at(-1) === name}
    />
  );
  return (
    <Layout title={`${f.title} · ${text().appName}`} nav="import">
      <EditTop href={`/data#${REFERENCE_CARD}`} label={s.back} />
      <div class="edit-head">
        <h1>{f.title}</h1>
        {part !== undefined && (
          <a class="button" href={`${SCALE_PATH}/new`}>
            {s.add}
          </a>
        )}
      </div>
      <Message notice={notice} problem={problem?.message} />
      {part === undefined || scale === undefined ? (
        <>
          <p class="hint">{f.noScale}</p>
          <form method="post" action={SCALE_PATH} class="scale-start">
            <input type="hidden" name="intent" value="example" />
            <button type="submit" data-busy={s.busy}>
              {f.start.example}
            </button>
            <p class="hint">{f.start.exampleHint}</p>
          </form>
          <a class="button quiet" href={SCALE_START_PATH}>
            {f.start.scratch}
          </a>
        </>
      ) : percentile !== undefined ? (
        <>
          <CeilingForm
            typed={ceiling ?? ceilingTyped(percentile.ceiling, anchors)}
            anchors={anchors}
            problem={problem}
          />
          <p class="hint rank-hint">{f.hint}</p>
          <ol class="edit-list edit-ordered rank-list">
            {listOrder(scale).map((name) => line(part, name))}
          </ol>
          <Total scale={percentile} />
          <SwitchLink />
        </>
      ) : (
        <>
          <p class="hint">{f.hint}</p>
          <h2 class="zone-head">{f.topRank}</h2>
          <ol class="edit-list edit-ordered rank-list">
            <RankLine
              part={part}
              name={topRank(scale) ?? ""}
              first
              last
              fixed
            />
          </ol>
          {zonesOf(scale)
            .map((zone, i) => (
              <>
                <h2 class="zone-head">{f.zoneName(i)}</h2>
                <ol class="edit-list edit-ordered rank-list">
                  {[...zone].reverse().map((name) => line(part, name))}
                </ol>
              </>
            ))
            .reverse()}
          <SwitchLink />
        </>
      )}
      <script type="module" src="/static/swap.js"></script>
    </Layout>
  );
}

/** The emblem the form shows: its colour, dots and family as typed, when they are valid. */
export function typedEmblem(typed: RankTyped): RankEmblem {
  const color = typed.color === OTHER_COLOR ? typed.otherColor : typed.color;
  const dots = Number(typed.dots);
  return {
    color: HEX.test(color) ? color : null,
    dots: typed.dots !== "" && Number.isInteger(dots) ? dots : null,
    family: null,
  };
}

/**
 * The form of one rank, a new one when `typed.original` is empty: name, share, colour
 * swatches, dots, family, a preview the script keeps up to date, « Placer après », then
 * « Enregistrer » and « Annuler ».
 */
export function RankFormPage({
  part,
  typed,
  problem,
}: {
  part: ScalePart;
  typed: RankTyped;
  problem?: RankProblem | undefined;
}) {
  const s = strings();
  const f = s.scale;
  const isNew = typed.original === "";
  const title = isNew ? f.newTitle : typed.original;
  const marked = (field: RankProblem["field"]) =>
    fieldAria(problem?.field === field);
  const colors = scaleColors(part);
  const swatch = colors.some((c) => c.color === typed.color);
  // A colour typed in « Autre couleur » or saved off the swatches stays picked there.
  const pickOther =
    typed.color === OTHER_COLOR || (typed.color !== "" && !swatch);
  const otherColor = HEX.test(typed.otherColor)
    ? typed.otherColor
    : pickOther && HEX.test(typed.color)
      ? typed.color
      : NEUTRAL;
  const families = [...new Set([...scaleFamilies(part), typed.family])].filter(
    (name) => name !== "" && name !== NEW_FAMILY,
  );
  const scale = part.scale;
  const isTop = !isNew && typed.original === topRank(scale);
  // « Placer après »: the ranks of each zone, highest zone first, without this one.
  const zones = zonesOf(scale)
    .map((zone, i) => ({
      zone: i,
      ranks: [...zone].reverse().filter((n) => n !== typed.original),
    }))
    .reverse();
  const preview = typedEmblem(typed);
  const previewName = typed.name.trim() === "" ? typed.original : typed.name;
  const autoDots = dotCount(previewName, undefined);
  return (
    <Layout title={`${title} · ${text().appName}`} nav="import">
      <EditTop href={SCALE_PATH} label={f.title} />
      <h1>{title}</h1>
      <FormCard className="edit-card">
        {problem !== undefined && (
          <p class="error" role="alert" id={ERROR_ID}>
            {problem.message}
          </p>
        )}
        <form
          method="post"
          action={SCALE_PATH}
          class="edit-form"
          data-edit-check
          data-rank-form
        >
          <input type="hidden" name="original" value={typed.original} />
          <label for="rank-name">{f.name}</label>
          <input
            id="rank-name"
            name="name"
            value={typed.name}
            required
            {...marked("name")}
          />
          {isTop && (
            <p class="hint" id="rank-top-hint">
              {f.topHint}
            </p>
          )}
          {scale.basis === "level" && !isTop && (
            <>
              <label for="rank-zone">{f.zone}</label>
              <select id="rank-zone" name="zone" {...marked("zone")}>
                {zones.map(({ zone }) => (
                  <option
                    value={String(zone)}
                    selected={String(zone) === typed.zone}
                  >
                    {f.zoneName(zone)}
                  </option>
                ))}
              </select>
            </>
          )}
          {scale.basis === "percentile" && (
            <>
              <label for="rank-share">{f.share}</label>
              <p class="hint" id="rank-share-hint">
                {f.shareHint}
              </p>
              <input
                id="rank-share"
                name="share"
                inputmode="decimal"
                value={typed.share}
                required
                {...fieldAria(problem?.field === "share", "rank-share-hint")}
              />
            </>
          )}
          <fieldset class="swatches" {...marked("color")}>
            <legend>{f.color}</legend>
            {colors.map((c) => (
              <label class="swatch" style={`--swatch:${c.color}`}>
                <input
                  type="radio"
                  name="color"
                  value={c.color}
                  checked={c.color === typed.color}
                />
                <span class="visually-hidden">{f.colorOf(c.ranks)}</span>
              </label>
            ))}
            <label class="swatch-text">
              <input
                type="radio"
                name="color"
                value={OTHER_COLOR}
                checked={pickOther}
              />
              {f.otherColor}
            </label>
            <label class="swatch-text">
              <input
                type="radio"
                name="color"
                value=""
                checked={typed.color === ""}
              />
              {f.noColor}
            </label>
          </fieldset>
          {/* Shown by the style while « Autre couleur » is picked. */}
          <div class="other-color">
            <label for="rank-other-color">{f.otherColorLabel}</label>
            <input
              type="color"
              id="rank-other-color"
              name="otherColor"
              value={otherColor}
            />
          </div>
          <label for="rank-dots">{f.dots}</label>
          <select id="rank-dots" name="dots" {...marked("dots")}>
            <option
              value=""
              selected={typed.dots === ""}
              data-auto={f.autoDots(0).replace("0", "#")}
            >
              {f.autoDots(autoDots)}
            </option>
            {Array.from({ length: 12 }, (_, i) => String(i + 1)).map((n) => (
              <option value={n} selected={n === typed.dots}>
                {n}
              </option>
            ))}
          </select>
          <label for="rank-family">{f.family}</label>
          <select id="rank-family" name="family" {...marked("family")}>
            <option value="" selected={typed.family === ""}>
              {f.noFamily}
            </option>
            {families.map((name) => (
              <option value={name} selected={name === typed.family}>
                {name}
              </option>
            ))}
            <option value={NEW_FAMILY} selected={typed.family === NEW_FAMILY}>
              {f.newFamilyOption}
            </option>
          </select>
          {/* Shown by the style while « + Nouvelle famille » is picked. */}
          <div class="edit-new">
            <label for="rank-new-family">{f.newFamily}</label>
            <input
              id="rank-new-family"
              name="newFamily"
              value={typed.newFamily}
              {...marked("family")}
            />
          </div>
          <div class="rank-preview" data-neutral={NEUTRAL}>
            <span class="label">{f.preview}</span>
            <Emblem rank={previewName} emblem={preview} size={64} />
            <strong>{previewName}</strong>
          </div>
          {!isTop && (
            <>
              <label for="rank-after">{f.after}</label>
              <p class="hint" id="rank-after-hint">
                {f.afterHint}
              </p>
              <select
                id="rank-after"
                name="after"
                {...fieldAria(problem?.field === "after", "rank-after-hint")}
              >
                <option value={AT_TOP} selected={typed.after === AT_TOP}>
                  {scale.basis === "level" ? f.atZoneTop : f.atTop}
                </option>
                {scale.basis === "level"
                  ? zones.map(({ zone, ranks }) => (
                      <optgroup label={f.zoneName(zone)}>
                        {ranks.map((name) => (
                          <option value={name} selected={name === typed.after}>
                            {name}
                          </option>
                        ))}
                      </optgroup>
                    ))
                  : zones.flatMap(({ ranks }) =>
                      ranks.map((name) => (
                        <option value={name} selected={name === typed.after}>
                          {name}
                        </option>
                      )),
                    )}
              </select>
            </>
          )}
          <div class="edit-actions">
            <button type="submit" name="intent" value="save" data-busy={s.busy}>
              {s.save}
            </button>
            <a class="button quiet" href={SCALE_PATH}>
              {s.cancel}
            </a>
            {!isNew && !isTop && (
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
 * The confirmation of a rank's delete: what holds it at the last session, before →
 * after, then « Annuler » back to the form or « Supprimer ». With the script, the form
 * page shows it in a window instead.
 */
export function RankDeletePage({
  name,
  holders,
}: {
  name: string;
  holders: readonly RankHolder[];
}) {
  const s = strings();
  const d = s.scale.remove;
  return (
    <Layout title={`${d.title} · ${text().appName}`} nav="import">
      <EditTop href={rankEditPath(name)} label={name} />
      <h1>{d.title}</h1>
      <p>{d.intro(name)}</p>
      <p>{holders.length === 0 ? d.none : d.holders}</p>
      {holders.length > 0 && (
        <ul class="edit-users">
          {holders.map((h) => (
            <li>
              {d.line(h.kind === "overall" ? d.overall : h.name, name, h.after)}
            </li>
          ))}
        </ul>
      )}
      <form method="post" action={SCALE_PATH} class="edit-confirm">
        <input type="hidden" name="original" value={name} />
        <input type="hidden" name="intent" value="delete" />
        <input type="hidden" name="confirm" value="1" />
        <div class="mark-actions">
          <a class="button quiet" href={rankEditPath(name)}>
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
 * « Partir de zéro »: the type of the scale, then its first ranks, one for a percentile
 * scale, or one per zone and the top rank for a level scale, which needs the number of
 * levels (`levels`).
 */
export function StartScalePage({
  typed,
  levels,
  problem,
}: {
  typed: StartTyped;
  levels: number | undefined;
  problem?: RankProblem | undefined;
}) {
  const s = strings();
  const f = s.scale;
  const t = f.start;
  return (
    <Layout title={`${t.title} · ${text().appName}`} nav="import">
      <EditTop href={SCALE_PATH} label={f.title} />
      <h1>{t.title}</h1>
      <FormCard className="edit-card">
        {problem !== undefined && (
          <p class="error" role="alert" id={ERROR_ID}>
            {problem.message}
          </p>
        )}
        <form method="post" action={SCALE_PATH} class="edit-form">
          <input type="hidden" name="intent" value="start" />
          <fieldset class="choices">
            <legend>{t.basis}</legend>
            <label>
              <input
                type="radio"
                name="basis"
                value="percentile"
                checked={typed.basis === "percentile"}
              />
              <span>
                {t.percentile}
                <span class="muted">{t.percentileHint}</span>
              </span>
            </label>
            <label>
              <input
                type="radio"
                name="basis"
                value="level"
                checked={typed.basis === "level"}
                disabled={levels === undefined}
              />
              <span>
                {t.level}
                <span class="muted">{t.levelHint}</span>
              </span>
            </label>
          </fieldset>
          {levels === undefined && (
            <div class="start-no-levels">
              <p class="hint">{t.noLevels}</p>
              <a class="button quiet" href={PERCENTILES_PATH}>
                {s.standards.fillPercentiles}
              </a>
            </div>
          )}
          {/* Each part is shown by the style while its type is picked. */}
          <div class="start-percentile">
            <label for="start-first">{t.first}</label>
            <p class="hint" id="start-first-hint">
              {t.firstHint}
            </p>
            <input
              id="start-first"
              name="first"
              value={typed.first}
              {...fieldAria(problem !== undefined, "start-first-hint")}
            />
          </div>
          {levels !== undefined && (
            <div class="start-level">
              <p class="hint">{t.zonesHint}</p>
              <label for="start-top">{f.topRank}</label>
              <input
                id="start-top"
                name="top"
                value={typed.top}
                {...fieldAria(problem !== undefined)}
              />
              {typed.zones
                .map((name, i) => (
                  <>
                    <label for={`start-zone-${String(i)}`}>
                      {f.zoneName(i)}
                    </label>
                    <input
                      id={`start-zone-${String(i)}`}
                      name={`zone-${String(i)}`}
                      value={name}
                      {...fieldAria(problem !== undefined)}
                    />
                  </>
                ))
                .reverse()}
            </div>
          )}
          <div class="edit-actions">
            <button type="submit" data-busy={s.busy}>
              {t.create}
            </button>
            <a class="button quiet" href={SCALE_PATH}>
              {s.cancel}
            </a>
          </div>
        </form>
      </FormCard>
    </Layout>
  );
}

/** Where a rank sits: its share on a percentile scale, its zone on a level scale. */
function placeText(scale: RankScale, name: string): string {
  const f = strings().scale;
  if (scale.basis === "percentile") {
    return percentText(scale.ranks.find((r) => r.name === name)?.share ?? 0);
  }
  const zone = zoneOf(scale, name);
  return zone === undefined ? f.topRank : f.zoneName(zone);
}

/**
 * « Changer de type »: towards a level scale, each rank's zone or « Rang du sommet »;
 * towards a percentile scale, each rank's share. Names and emblems stay.
 */
export function SwitchScalePage({
  part,
  typed,
  levels,
  problem,
}: {
  part: ScalePart;
  typed: SwitchTyped;
  levels: number | undefined;
  problem?: RankProblem | undefined;
}) {
  const s = strings();
  const f = s.scale;
  const w = f.switch;
  const toLevel = part.scale.basis === "percentile";
  const tooFew =
    toLevel && levels !== undefined && typed.ranks.length - 1 < levels;
  return (
    <Layout title={`${w.title} · ${text().appName}`} nav="import">
      <EditTop href={SCALE_PATH} label={f.title} />
      <h1>{w.title}</h1>
      <p>{toLevel ? w.toLevel : w.toPercentile}</p>
      <p class="hint">{w.keep}</p>
      {toLevel && levels === undefined ? (
        <div class="start-no-levels">
          <p class="hint">{f.start.noLevels}</p>
          <a class="button quiet" href={PERCENTILES_PATH}>
            {s.standards.fillPercentiles}
          </a>
        </div>
      ) : tooFew ? (
        <p class="error">{w.tooFew(levels + 1)}</p>
      ) : (
        <FormCard className="edit-card">
          {problem !== undefined && (
            <p class="error" role="alert" id={ERROR_ID}>
              {problem.message}
            </p>
          )}
          <form
            method="post"
            action={SCALE_PATH}
            class="edit-form"
            data-edit-check
          >
            <input type="hidden" name="intent" value="switch" />
            {toLevel && <p class="hint">{w.zonesHint}</p>}
            {typed.ranks.map((name, i) => {
              const id = `switch-${String(i)}`;
              const value = typed.values[i] ?? "";
              return (
                <>
                  <input type="hidden" name="rank" value={name} />
                  {toLevel ? (
                    <>
                      <label for={id}>{name}</label>
                      <select
                        id={id}
                        name="value"
                        {...fieldAria(problem?.field === "zone")}
                      >
                        <option value={TOP_ZONE} selected={value === TOP_ZONE}>
                          {f.topRank}
                        </option>
                        {Array.from({ length: levels ?? 0 }, (_, zone) => zone)
                          .reverse()
                          .map((zone) => (
                            <option
                              value={String(zone)}
                              selected={value === String(zone)}
                            >
                              {f.zoneName(zone)}
                            </option>
                          ))}
                      </select>
                    </>
                  ) : (
                    <>
                      <label for={id}>{w.shareOf(name)}</label>
                      <input
                        id={id}
                        name="value"
                        inputmode="decimal"
                        value={value}
                        {...fieldAria(problem?.field === "share")}
                      />
                    </>
                  )}
                </>
              );
            })}
            <div class="edit-actions">
              <button type="submit" data-busy={s.busy}>
                {w.next}
              </button>
              <a class="button quiet" href={SCALE_PATH}>
                {s.cancel}
              </a>
            </div>
          </form>
        </FormCard>
      )}
      <script type="module" src="/static/edit.js"></script>
    </Layout>
  );
}

/**
 * The confirmation of « Changer de type »: each rank before → after, then « Annuler »
 * back to the form or « Changer ». With the script, the form page shows it in a window.
 */
export function SwitchConfirmPage({
  before,
  after,
  typed,
}: {
  before: RankScale;
  after: RankScale;
  typed: SwitchTyped;
}) {
  const s = strings();
  const w = s.scale.switch;
  return (
    <Layout title={`${w.title} · ${text().appName}`} nav="import">
      <EditTop href={SCALE_SWITCH_PATH} label={w.title} />
      <h1>{w.title}</h1>
      <p>{w.confirmIntro}</p>
      <ul class="edit-users">
        {listOrder(after).map((name) => (
          <li>
            {w.line(name, placeText(before, name), placeText(after, name))}
          </li>
        ))}
      </ul>
      <form method="post" action={SCALE_PATH} class="edit-confirm">
        <input type="hidden" name="intent" value="switch" />
        <input type="hidden" name="confirm" value="1" />
        {typed.ranks.map((name, i) => (
          <>
            <input type="hidden" name="rank" value={name} />
            <input type="hidden" name="value" value={typed.values[i] ?? ""} />
          </>
        ))}
        <div class="mark-actions">
          <a class="button quiet" href={SCALE_SWITCH_PATH}>
            {s.cancel}
          </a>
          <button type="submit" class="button" data-busy={s.busy}>
            {w.confirm}
          </button>
        </div>
      </form>
    </Layout>
  );
}
