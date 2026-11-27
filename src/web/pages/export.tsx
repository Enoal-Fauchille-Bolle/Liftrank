import { NAME_MAX_LENGTH, PERIODS, type MuscleGroup } from "../export.ts";
import { strings } from "../strings.ts";
import { MissingData } from "./missing.tsx";
import { BackLink, FormCard, Layout } from "./layout.tsx";

export type ExportView =
  | {
      readonly state: "ready";
      /** Every exercise with a working set, under its muscle. */
      readonly groups: readonly MuscleGroup<{ readonly exercise: string }>[];
      /** Whether some sets are taken out of the ranking, which shows their box. */
      readonly marked: boolean;
    }
  | { readonly state: "no-reference" | "no-sets" };

const NAME_ID = "export-name";
const NAME_HINT_ID = "export-name-hint";

/** A box before its text, ticked unless said otherwise. */
function Check({
  name,
  value = "1",
  label,
  checked = true,
}: {
  name: string;
  value?: string;
  label: string;
  checked?: boolean;
}) {
  return (
    <label class="check">
      <input type="checkbox" name={name} value={value} checked={checked} />
      {label}
    </label>
  );
}

/** What the document holds; « Poids de corps » stays unticked, as it is personal. */
function PartsCard({ marked }: { marked: boolean }) {
  const p = strings.export.parts;
  return (
    <FormCard>
      <fieldset class="export-set">
        <legend>{p.legend}</legend>
        <Check name="part" value="bests" label={p.bests} />
        <Check name="part" value="evolution" label={p.evolution} />
        <div class="export-sub">
          <Check name="charts" label={strings.export.charts} />
          <Check name="tables" label={strings.export.tables} />
        </div>
        <Check name="part" value="sessions" label={p.sessions} />
        {marked && (
          <div class="export-sub">
            <Check
              name="removed"
              label={strings.export.removed}
              checked={false}
            />
          </div>
        )}
        <Check name="part" value="records" label={p.records} />
        <Check
          name="part"
          value="bodyweight"
          label={p.bodyweight}
          checked={false}
        />
      </fieldset>
    </FormCard>
  );
}

/** The ready-made periods, then two dates that only « Personnalisé » shows. */
function PeriodCard() {
  const p = strings.export.period;
  return (
    <FormCard>
      <fieldset class="switch export-set export-period">
        <legend>{p.legend}</legend>
        <div>
          {PERIODS.map((period) => (
            <label>
              <input
                type="radio"
                name="period"
                value={period}
                checked={period === "all"}
              />
              <span>{p[period]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {/* Shown by the style sheet once « Personnalisé » is picked. */}
      <div class="export-dates">
        <div>
          <label for="export-from">{p.from}</label>
          <input type="date" id="export-from" name="from" />
        </div>
        <div>
          <label for="export-to">{p.to}</label>
          <input type="date" id="export-to" name="to" />
        </div>
      </div>
    </FormCard>
  );
}

/** One box per muscle, which the script ties to the boxes of its exercises. */
function ExercisesCard({
  groups,
}: {
  groups: readonly MuscleGroup<{ readonly exercise: string }>[];
}) {
  const e = strings.export.exercises;
  return (
    <FormCard>
      <fieldset class="export-set">
        <legend>{e.legend}</legend>
        <p class="hint">{e.hint}</p>
        <ul class="export-muscles">
          {groups.map((group, index) => (
            <li>
              <label class="check">
                <input type="checkbox" checked data-group={String(index)} />
                {group.muscle === "" ? e.other : group.muscle}
              </label>
              <details>
                <summary>{e.count(group.items.length)}</summary>
                {group.items.map((item) => (
                  <label class="check">
                    <input
                      type="checkbox"
                      name="ex"
                      value={item.exercise}
                      checked
                      data-in={String(index)}
                    />
                    {item.exercise}
                  </label>
                ))}
              </details>
            </li>
          ))}
        </ul>
      </fieldset>
    </FormCard>
  );
}

/**
 * The choices of the export, sent to the printable page in its address. The script
 * there sends the exercises left out instead of those kept, which keeps it short.
 */
export function ExportPage({ view }: { view: ExportView }) {
  const s = strings.export;
  return (
    <Layout title={`${s.title} · ${strings.appName}`} nav="settings">
      <div class="page-top">
        <BackLink href="/settings" label={s.back} history />
        <p class="eyebrow">{s.eyebrow}</p>
      </div>
      <h1>{s.title}</h1>
      {view.state !== "ready" ? (
        <MissingData state={view.state} />
      ) : (
        <form
          method="get"
          action="/export/print"
          class="export-form"
          data-export=""
        >
          <div class="settings-grid">
            <PartsCard marked={view.marked} />
            <PeriodCard />
            <ExercisesCard groups={view.groups} />
            <FormCard>
              <label for={NAME_ID}>{s.name.label}</label>
              <p class="hint" id={NAME_HINT_ID}>
                {s.name.hint}
              </p>
              <input
                type="text"
                id={NAME_ID}
                name="name"
                maxlength={NAME_MAX_LENGTH}
                autocomplete="off"
                aria-describedby={NAME_HINT_ID}
              />
              <button type="submit">{s.submit}</button>
            </FormCard>
          </div>
          <script type="module" src="/static/export.js"></script>
        </form>
      )}
    </Layout>
  );
}
