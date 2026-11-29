import type { Child, PropsWithChildren } from "hono/jsx";
import { ERASE_CHOICES, type EraseChoice } from "../../db/erase.ts";
import { BodyweightCard, type BodyweightSection } from "./bodyweights.tsx";
import { DevicesCard, type DevicesSection } from "./devices.tsx";
import { ERROR_ID, fieldAria } from "./fields.ts";
import { FormCard, LanguageSwitch, Layout, ThemeSwitch } from "./layout.tsx";
import { text } from "../language.ts";

/** The forms of the page that ask for the current password. */
export type SettingsForm = "username" | "password" | "restore" | "erase";

/** The field an error concerns. */
export type SettingsErrorField =
  "username" | "current" | "password" | "confirm" | "choice" | "file";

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
  | "restored"
  | `erased-${Exclude<EraseChoice, "everything">}`;

const PASSWORD_HINT_ID = "new-password-hint";

// Each form sends to its own card, so the answer opens scrolled to it (FormCard).
const USERNAME_CARD = "username-card";
const PASSWORD_CARD = "password-card";
const THEME_CARD = "theme-card";
const LANGUAGE_CARD = "language-card";
const RANKING_CARD = "ranking-card";
const EXPORT_CARD = "export-card";
const BACKUP_CARD = "backup-card";
const ERASE_CARD = "erase-card";

/** One switch per muscle that can be ranked; each sends its own form. */
function RankingCard({
  muscles,
}: {
  muscles: readonly { readonly muscle: string; readonly out: boolean }[];
}) {
  const m = text().marks.settings;
  return (
    <FormCard id={RANKING_CARD}>
      <h3>{m.title}</h3>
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
function ExportCard() {
  const e = text().settings.export;
  return (
    <FormCard id={EXPORT_CARD} className="group-wide">
      <h3>{e.title}</h3>
      <p class="hint">{e.hint}</p>
      <a class="button quiet export-open" href="/export">
        {e.open}
      </a>
    </FormCard>
  );
}

/**
 * Downloads a copy of the database without the account, and puts one back after the
 * current password, since a restore erases what is there.
 */
function BackupCard({
  error,
  saved,
}: {
  error: SettingsError | undefined;
  saved: SettingsSaved | undefined;
}) {
  const b = text().settings.backup;
  const marked = (field: SettingsErrorField) =>
    fieldAria(error?.form === "restore" && error.field === field);
  return (
    <FormCard id={BACKUP_CARD} className="group-wide">
      <h3>{b.title}</h3>
      <p class="hint">{b.hint}</p>
      <a
        class="button quiet backup-download"
        href="/settings/backup"
        download=""
      >
        {b.download}
      </a>
      {/* Red like the danger zone: a restore erases the current data. */}
      <div class="restore-zone">
        <h4>{b.restoreTitle}</h4>
        <p class="restore-warning">{b.restoreWarning}</p>
        <p class="hint">{b.restoreHint}</p>
        <Outcome form="restore" error={error} saved={saved} />
        <form
          method="post"
          action={`/settings/restore#${BACKUP_CARD}`}
          enctype="multipart/form-data"
          data-swap=""
        >
          <label for="restore-file">{b.file}</label>
          <input
            id="restore-file"
            name="file"
            type="file"
            accept=".db,application/vnd.sqlite3,application/x-sqlite3"
            required
            {...marked("file")}
          />
          <label for="restore-current">{text().settings.current}</label>
          <input
            id="restore-current"
            name="current"
            type="password"
            autocomplete="current-password"
            required
            {...marked("current")}
          />
          <button type="submit" class="danger" data-busy={b.busy}>
            {b.submit}
          </button>
        </form>
      </div>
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
    <FormCard id={ERASE_CARD} className="danger-card group-wide">
      <h3>{e.title}</h3>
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
  return error?.form === form ? (
    <Refusal error={error} />
  ) : (
    <Saved form={form} saved={saved} />
  );
}

function Refusal({ error }: { error: SettingsError }) {
  return (
    <p class="error" role="alert" id={ERROR_ID}>
      {error.message}
    </p>
  );
}

function Saved({
  form,
  saved,
}: {
  form: SettingsForm;
  saved: SettingsSaved | undefined;
}) {
  const s = text().settings;
  const messages: Record<SettingsSaved, [SettingsForm, string]> = {
    username: ["username", s.username.saved],
    password: ["password", s.password.saved],
    "password-others": ["password", s.password.savedOthers],
    restored: ["restore", s.backup.restored],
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

/** A titled group of cards: one column on a phone, two cards per row on wide screens. */
function Group({ title, children }: PropsWithChildren<{ title: string }>) {
  return (
    <section class="settings-group">
      <h2 class="group-title">{title}</h2>
      <div class="group-grid">{children}</div>
    </section>
  );
}

/**
 * One folded line of the account card, its form under it. It opens on its own when its
 * form was refused, so the error shows; the saved message sits under the line, outside
 * the fold, so it shows with the line folded. The id stays on the line, so the form's
 * answer opens scrolled to it and `swap.js` focuses its message.
 */
function AccountRow({
  id,
  title,
  value,
  open,
  saved,
  children,
}: PropsWithChildren<{
  id: string;
  title: string;
  value?: string;
  open: boolean;
  saved: Child;
}>) {
  return (
    <div class="account-row" id={id}>
      <details open={open}>
        <summary>
          <span class="account-what">
            <b>{title}</b>
            {value !== undefined && <span>{value}</span>}
          </span>
          <span class="button quiet account-edit">{text().settings.edit}</span>
        </summary>
        {children}
      </details>
      {saved}
    </div>
  );
}

/** « Annuler », hidden until `settings.js` shows it, then the form's own button. */
function RowActions({ submit }: { submit: string }) {
  return (
    <div class="row-actions">
      <button type="button" class="quiet fold-cancel" data-fold="">
        {text().settings.cancel}
      </button>
      <button type="submit">{submit}</button>
    </div>
  );
}

/**
 * Four groups, the most used first and the danger zone last: training, display,
 * account, data. The username and the password fold into one line each, and their
 * forms, like the danger zone, ask for the current password.
 * The theme and language switches sit here too, to keep the top bar on one row.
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
  const refused = (form: SettingsForm) =>
    error?.form === form ? <Refusal error={error} /> : null;
  return (
    <Layout title={`${s.title} · ${text().appName}`} nav="settings">
      <h1>{s.title}</h1>
      <Group title={s.groups.training}>
        <BodyweightCard section={bodyweights} />
        {muscles !== undefined && muscles.length > 0 && (
          <RankingCard muscles={muscles} />
        )}
      </Group>
      <Group title={s.groups.display}>
        <FormCard id={THEME_CARD}>
          <h3>{text().theme.label}</h3>
          <ThemeSwitch anchor={THEME_CARD} />
        </FormCard>
        <FormCard id={LANGUAGE_CARD}>
          <h3>{text().language.label}</h3>
          <LanguageSwitch anchor={LANGUAGE_CARD} />
        </FormCard>
      </Group>
      <Group title={s.groups.account}>
        <FormCard className="account-card">
          <AccountRow
            id={USERNAME_CARD}
            title={s.username.title}
            value={username}
            open={error?.form === "username"}
            saved={<Saved form="username" saved={saved} />}
          >
            {refused("username")}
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
              <RowActions submit={s.username.submit} />
            </form>
          </AccountRow>
          <AccountRow
            id={PASSWORD_CARD}
            title={s.password.title}
            open={error?.form === "password"}
            saved={<Saved form="password" saved={saved} />}
          >
            {refused("password")}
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
              <RowActions submit={s.password.submit} />
            </form>
          </AccountRow>
        </FormCard>
        <DevicesCard section={devices} />
      </Group>
      <Group title={s.groups.data}>
        <ExportCard />
        <BackupCard error={error} saved={saved} />
        <EraseCard error={error} saved={saved} choice={eraseChoice} />
      </Group>
      {/* Sends the forms in the background instead of reloading the page. */}
      <script type="module" src="/static/swap.js"></script>
      <script type="module" src="/static/marks.js"></script>
      <script type="module" src="/static/devices.js"></script>
      <script type="module" src="/static/settings.js"></script>
    </Layout>
  );
}
