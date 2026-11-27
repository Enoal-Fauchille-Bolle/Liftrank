import { strings } from "../strings.ts";
import { BodyweightCard, type BodyweightSection } from "./bodyweights.tsx";
import { ERROR_ID, fieldAria } from "./fields.ts";
import { FormCard, Layout, ThemeSwitch } from "./layout.tsx";

/** The two forms of the page. */
export type SettingsForm = "username" | "password";

/** The field an error concerns. */
export type SettingsErrorField =
  "username" | "current" | "password" | "confirm";

/** A refused form: its message and the field to mark. */
export interface SettingsError {
  readonly form: SettingsForm;
  readonly message: string;
  readonly field: SettingsErrorField;
}

/** What the last saved form changed. */
export type SettingsSaved = "username" | "password" | "password-others";

const PASSWORD_HINT_ID = "new-password-hint";

// Each form sends to its own card, so the answer opens scrolled to it (FormCard).
const USERNAME_CARD = "username-card";
const PASSWORD_CARD = "password-card";
const THEME_CARD = "theme-card";
const RANKING_CARD = "ranking-card";
const EXPORT_CARD = "export-card";

/** One switch per muscle that can be ranked; each sends its own form. */
function RankingCard({
  muscles,
  order,
}: {
  muscles: readonly { readonly muscle: string; readonly out: boolean }[];
  order: number;
}) {
  const m = strings.marks.settings;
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
  const e = strings.settings.export;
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
  const s = strings.settings;
  const message =
    form === "username"
      ? saved === "username"
        ? s.username.saved
        : undefined
      : saved === "password"
        ? s.password.saved
        : saved === "password-others"
          ? s.password.savedOthers
          : undefined;
  return message === undefined ? null : (
    <p class="notice" role="status">
      {message}
    </p>
  );
}

/**
 * Two forms, each confirmed by the current password: the username, and the password
 * with the choice to end the other sessions (ticked unless the visitor unticked it).
 * The theme switch sits here too, to keep the top bar on one row, and the body weights.
 */
export function SettingsPage({
  username,
  minLength,
  error,
  saved,
  typedUsername,
  logoutOthers = true,
  bodyweights,
  muscles,
}: {
  username: string;
  minLength: number;
  error?: SettingsError;
  saved?: SettingsSaved | undefined;
  /** The name typed in a refused username form, shown again. */
  typedUsername?: string;
  logoutOthers?: boolean;
  bodyweights: BodyweightSection;
  /** Muscles that can be ranked, absent before the reference data and the sets. */
  muscles?:
    readonly { readonly muscle: string; readonly out: boolean }[] | undefined;
}) {
  const s = strings.settings;
  const marked = (form: SettingsForm, field: SettingsErrorField) =>
    fieldAria(error?.form === form && error.field === field);
  return (
    <Layout title={`${s.title} · ${strings.appName}`} nav="settings">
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
          <FormCard id={THEME_CARD} order={3}>
            <h2>{strings.theme.label}</h2>
            <ThemeSwitch anchor={THEME_CARD} />
          </FormCard>
          <BodyweightCard section={bodyweights} order={4} />
          <ExportCard order={6} />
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
          {muscles !== undefined && muscles.length > 0 && (
            <RankingCard muscles={muscles} order={5} />
          )}
        </div>
      </div>
      {/* Sends the forms in the background instead of reloading the page. */}
      <script type="module" src="/static/swap.js"></script>
      <script type="module" src="/static/marks.js"></script>
    </Layout>
  );
}
