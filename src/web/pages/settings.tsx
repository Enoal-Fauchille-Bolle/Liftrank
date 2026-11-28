import { ERASE_CHOICES, type EraseChoice } from "../../db/erase.ts";
import { BodyweightCard, type BodyweightSection } from "./bodyweights.tsx";
import { DevicesCard, type DevicesSection } from "./devices.tsx";
import { ERROR_ID, fieldAria } from "./fields.ts";
import { FormCard, LanguageSwitch, Layout, ThemeSwitch } from "./layout.tsx";
import { text } from "../language.ts";

/** The forms of the page that ask for the current password. */
export type SettingsForm = "username" | "password" | "erase";

/** The field an error concerns. */
export type SettingsErrorField =
  "username" | "current" | "password" | "confirm" | "choice";

/** A refused form: its message and the field to mark. */
export interface SettingsError {
  readonly form: SettingsForm;
  readonly message: string;
  readonly field: SettingsErrorField;
}

/** What the last saved form changed; a full reset leaves the page, so it has none. */
export type SettingsSaved =
  | "username"
  | "password"
  | "password-others"
  | `erased-${Exclude<EraseChoice, "everything">}`;

const PASSWORD_HINT_ID = "new-password-hint";

// Each form sends to its own card, so the answer opens scrolled to it (FormCard).
const USERNAME_CARD = "username-card";
const PASSWORD_CARD = "password-card";
const THEME_CARD = "theme-card";
const LANGUAGE_CARD = "language-card";
const RANKING_CARD = "ranking-card";
const EXPORT_CARD = "export-card";
const ERASE_CARD = "erase-card";

/** One switch per muscle that can be ranked; each sends its own form. */
function RankingCard({
  muscles,
  order,
}: {
  muscles: readonly { readonly muscle: string; readonly out: boolean }[];
  order: number;
}) {
  const m = text().marks.settings;
  return (
    <FormCard id={RANKING_CARD} order={order}>
      <h2>{m.title}</h2>
      <p class="hint">{m.hint}</p>
      <ul class="muscle-switches">
        {muscles.map(({ muscle, out }) => (
          <li>
            <form method="post" action="/marks" data-marks="">
              <input type="hidden" name="kind" value="muscle" />
              <input type="hidden" name="name" value={muscle} />
              <input
                type="hidden"
                name="back"
                value={`/settings#${RANKING_CARD}`}
              />
              <span class={out ? "muscle-name muted" : "muscle-name"}>
                {muscle}
              </span>
              <span class="muted">{out ? m.out : m.counted}</span>
              <button
                type="submit"
                class="toggle"
                name="to"
                value={out ? "follow" : "out"}
                role="switch"
                aria-checked={out ? "false" : "true"}
                aria-label={m.label(muscle)}
              ></button>
            </form>
          </li>
        ))}
      </ul>
    </FormCard>
  );
}

/** Leads to the export page, which prepares the document to save as a PDF. */
function ExportCard({ order }: { order: number }) {
  const e = text().settings.export;
  return (
    <FormCard id={EXPORT_CARD} order={order}>
      <h2>{e.title}</h2>
      <p class="hint">{e.hint}</p>
      <a class="button quiet export-open" href="/export">
        {e.open}
      </a>
    </FormCard>
  );
}

/**
 * Erases data, each choice holding the one before it, after the current password. No
 * choice is ticked at first, so the visitor always picks one on purpose.
 */
function EraseCard({
  error,
  saved,
  choice,
}: {
  error: SettingsError | undefined;
  saved: SettingsSaved | undefined;
  /** The choice of a form refused for its password, ticked again. */
  choice: EraseChoice | undefined;
}) {
  const e = text().settings.erase;
  const marked = (field: SettingsErrorField) =>
    fieldAria(error?.form === "erase" && error.field === field);
  return (
    <FormCard id={ERASE_CARD} className="danger-card">
      <h2>{e.title}</h2>
      <p class="hint">{e.hint}</p>
      <Outcome form="erase" error={error} saved={saved} />
      <form method="post" action={`/settings/erase#${ERASE_CARD}`} data-swap="">
        <fieldset class="erase-choices" role="radiogroup" {...marked("choice")}>
          <legend>{e.legend}</legend>
          {ERASE_CHOICES.map((option) => (
            <label class="erase-choice">
              <input
                type="radio"
                name="choice"
                value={option}
                checked={option === choice}
                required
              />
              <span>{e.choices[option].label}</span>
              <small>{e.choices[option].hint}</small>
            </label>
          ))}
        </fieldset>
        <label for="erase-current">{text().settings.current}</label>
        <input
          id="erase-current"
          name="current"
          type="password"
          autocomplete="current-password"
          required
          {...marked("current")}
        />
        <button type="submit" class="danger">
          {e.submit}
        </button>
      </form>
    </FormCard>
  );
}

function Outcome({
  form,
  error,
  saved,
}: {
  form: SettingsForm;
  error: SettingsError | undefined;
  saved: SettingsSaved | undefined;
}) {
  if (error?.form === form) {
    return (
      <p class="error" role="alert" id={ERROR_ID}>
        {error.message}
      </p>
    );
  }
  const s = text().settings;
  const messages: Record<SettingsSaved, [SettingsForm, string]> = {
    username: ["username", s.username.saved],
    password: ["password", s.password.saved],
    "password-others": ["password", s.password.savedOthers],
    "erased-workouts": ["erase", s.erase.erased.workouts],
    "erased-bodyweights": ["erase", s.erase.erased.bodyweights],
    "erased-data": ["erase", s.erase.erased.data],
  };
  const entry = saved === undefined ? undefined : messages[saved];
  const message = entry?.[0] === form ? entry[1] : undefined;
  return message === undefined ? null : (
    <p class="notice" role="status">
      {message}
    </p>
  );
}

/**
 * Three forms, each confirmed by the current password: the username, the password
 * with the choice to end the other sessions (ticked unless the visitor unticked it),
 * and the danger zone that erases data.
 * The theme and language switches sit here too, to keep the top bar on one row, and the
 * body weights and the logged-in devices.
 */
export function SettingsPage({
  username,
  minLength,
  error,
  saved,
  typedUsername,
  logoutOthers = true,
  eraseChoice,
  bodyweights,
  devices,
  muscles,
}: {
  username: string;
  minLength: number;
  error?: SettingsError;
  saved?: SettingsSaved | undefined;
  /** The name typed in a refused username form, shown again. */
  typedUsername?: string;
  logoutOthers?: boolean;
  eraseChoice?: EraseChoice | undefined;
  bodyweights: BodyweightSection;
  devices: DevicesSection;
  /** Muscles that can be ranked, absent before the reference data and the sets. */
  muscles?:
    readonly { readonly muscle: string; readonly out: boolean }[] | undefined;
}) {
  const s = text().settings;
  const marked = (form: SettingsForm, field: SettingsErrorField) =>
    fieldAria(error?.form === form && error.field === field);
  return (
    <Layout title={`${s.title} · ${text().appName}`} nav="settings">
      <h1>{s.title}</h1>
      {/* Two columns that stack on their own, so no card leaves a hole beside another. */}
      <div class="columns">
        <div class="column">
          <FormCard id={USERNAME_CARD} order={1}>
            <h2>{s.username.title}</h2>
            <Outcome form="username" error={error} saved={saved} />
            <form
              method="post"
              action={`/settings/username#${USERNAME_CARD}`}
              data-swap=""
            >
              <label for="new-username">{s.username.field}</label>
              <input
                id="new-username"
                name="username"
                type="text"
                autocomplete="username"
                value={typedUsername ?? username}
                required
                {...marked("username", "username")}
              />
              <label for="username-current">{s.current}</label>
              <input
                id="username-current"
                name="current"
                type="password"
                autocomplete="current-password"
                required
                {...marked("username", "current")}
              />
              <button type="submit">{s.username.submit}</button>
            </form>
          </FormCard>
          <FormCard id={THEME_CARD} order={4}>
            <h2>{text().theme.label}</h2>
            <ThemeSwitch anchor={THEME_CARD} />
          </FormCard>
          <FormCard id={LANGUAGE_CARD} order={5}>
            <h2>{text().language.label}</h2>
            <LanguageSwitch anchor={LANGUAGE_CARD} />
          </FormCard>
          <BodyweightCard section={bodyweights} order={6} />
          <ExportCard order={8} />
        </div>
        <div class="column">
          <FormCard id={PASSWORD_CARD} order={2}>
            <h2>{s.password.title}</h2>
            <Outcome form="password" error={error} saved={saved} />
            <form
              method="post"
              action={`/settings/password#${PASSWORD_CARD}`}
              data-swap=""
            >
              {/* Lets password managers file the new password under this account. */}
              <input
                type="hidden"
                name="username"
                autocomplete="username"
                value={username}
              />
              <label for="password-current">{s.current}</label>
              <input
                id="password-current"
                name="current"
                type="password"
                autocomplete="current-password"
                required
                {...marked("password", "current")}
              />
              <label for="new-password">{s.password.field}</label>
              <p class="hint" id={PASSWORD_HINT_ID}>
                {s.password.hint(minLength)}
              </p>
              <input
                id="new-password"
                name="password"
                type="password"
                autocomplete="new-password"
                minlength={minLength}
                required
                {...fieldAria(
                  error?.form === "password" && error.field === "password",
                  PASSWORD_HINT_ID,
                )}
              />
              <label for="new-confirm">{s.password.confirm}</label>
              <input
                id="new-confirm"
                name="confirm"
                type="password"
                autocomplete="new-password"
                minlength={minLength}
                required
                {...marked("password", "confirm")}
              />
              <label class="check">
                <input
                  type="checkbox"
                  name="logout"
                  value="on"
                  checked={logoutOthers}
                />
                {s.password.logoutOthers}
              </label>
              <button type="submit">{s.password.submit}</button>
            </form>
          </FormCard>
          <DevicesCard section={devices} order={3} />
          {muscles !== undefined && muscles.length > 0 && (
            <RankingCard muscles={muscles} order={7} />
          )}
        </div>
      </div>
      <EraseCard error={error} saved={saved} choice={eraseChoice} />
      {/* Sends the forms in the background instead of reloading the page. */}
      <script type="module" src="/static/swap.js"></script>
      <script type="module" src="/static/marks.js"></script>
      <script type="module" src="/static/devices.js"></script>
    </Layout>
  );
}
