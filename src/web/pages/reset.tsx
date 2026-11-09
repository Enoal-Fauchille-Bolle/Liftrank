import { strings } from "../strings.ts";
import { ERROR_ID, fieldAria } from "./fields.ts";
import { FormCard, Layout } from "./layout.tsx";

const STEPS = 3;

function Head({ step, intro }: { step: number; intro: string }) {
  const s = strings.reset;
  return (
    <>
      <div class="form-top">
        <a class="back" href="/login" title={s.back}>
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <path d="M19 12H5M11 6l-6 6 6 6" />
          </svg>
          <span class="visually-hidden">{s.back}</span>
        </a>
        <p class="eyebrow step">{s.step(step, STEPS)}</p>
      </div>
      <h1>{s.title}</h1>
      <p class="muted">{intro}</p>
    </>
  );
}

function ErrorMessage({ error }: { error: string | undefined }) {
  return error === undefined ? null : (
    <p class="error" role="alert" id={ERROR_ID}>
      {error}
    </p>
  );
}

/** Step 1: the button that prints a code in the logs. `error` says why a code ended. */
export function ResetRequestPage({
  minutes,
  error,
}: {
  minutes: number;
  error?: string | undefined;
}) {
  const s = strings.reset;
  return (
    <Layout title={`${s.title} · ${strings.appName}`}>
      <FormCard>
        <Head step={1} intro={s.requestIntro(minutes)} />
        <ErrorMessage error={error} />
        <form method="post" action="/reset/request">
          <button type="submit">{s.requestSubmit}</button>
        </form>
      </FormCard>
    </Layout>
  );
}

/** Step 2: the code alone. An error always concerns the code. */
export function ResetCodePage({
  minutes,
  error,
}: {
  minutes: number;
  error?: string;
}) {
  const s = strings.reset;
  return (
    <Layout title={`${s.title} · ${strings.appName}`}>
      <FormCard>
        <Head step={2} intro={s.codeIntro(minutes)} />
        <ErrorMessage error={error} />
        <form method="post" action="/reset">
          <label for="code">{s.code}</label>
          <input
            id="code"
            class="code"
            name="code"
            type="text"
            autocomplete="off"
            autocapitalize="characters"
            spellcheck={false}
            required
            {...fieldAria(error !== undefined)}
          />
          <button type="submit">{s.codeSubmit}</button>
        </form>
      </FormCard>
    </Layout>
  );
}

/** The password field an error concerns. */
export type PasswordField = "password" | "confirm";

const PASSWORD_HINT_ID = "password-hint";

/**
 * Step 3: the new password, typed twice. The accepted code travels in a hidden field
 * and is checked again on submit. The username is shown, in case it was forgotten too,
 * and sits in a hidden field so password managers file the new password under it.
 */
export function ResetPasswordPage({
  code,
  username,
  minLength,
  error,
  errorField,
}: {
  code: string;
  username: string;
  minLength: number;
  error?: string;
  errorField?: PasswordField;
}) {
  const s = strings.reset;
  return (
    <Layout title={`${s.title} · ${strings.appName}`}>
      <FormCard>
        <Head step={3} intro={s.passwordIntro} />
        <p class="account">{s.account(username)}</p>
        <ErrorMessage error={error} />
        <form method="post" action="/reset/password">
          <input type="hidden" name="code" value={code} />
          <input
            type="hidden"
            name="username"
            autocomplete="username"
            value={username}
          />
          <label for="password">{s.password}</label>
          <p class="hint" id={PASSWORD_HINT_ID}>
            {s.passwordHint(minLength)}
          </p>
          <input
            id="password"
            name="password"
            type="password"
            autocomplete="new-password"
            minlength={minLength}
            required
            {...fieldAria(errorField === "password", PASSWORD_HINT_ID)}
          />
          <label for="confirm">{s.confirm}</label>
          <input
            id="confirm"
            name="confirm"
            type="password"
            autocomplete="new-password"
            minlength={minLength}
            required
            {...fieldAria(errorField === "confirm")}
          />
          <button type="submit">{s.submit}</button>
        </form>
      </FormCard>
    </Layout>
  );
}
