import { ERROR_ID, fieldAria } from "./fields.ts";
import { FormCard, Layout } from "./layout.tsx";
import { text } from "../language.ts";
import { SecretInput } from "./secret-input.tsx";

/** Step 1: the setup code alone. An error always concerns the code. */
export function SetupCodePage({ error }: { error?: string }) {
  const s = text().setup;
  return (
    <Layout title={`${s.title} · ${text().appName}`}>
      <FormCard>
        <p class="eyebrow step">{s.step(1, 2)}</p>
        <h1>{s.title}</h1>
        <p class="muted">{s.codeIntro}</p>
        {error !== undefined && (
          <p class="error" role="alert" id={ERROR_ID}>
            {error}
          </p>
        )}
        <form method="post" action="/setup">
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

/** The account field an error concerns. */
export type AccountField = "username" | "password" | "confirm";

const PASSWORD_HINT_ID = "password-hint";

/**
 * Step 2: username and password. The accepted code travels in a hidden field and is
 * checked again on submit. `minlength` stops a short password in the browser, so the
 * form is not sent back empty; the server checks the length too.
 */
export function SetupAccountPage({
  code,
  minLength,
  error,
  errorField,
  username = "",
}: {
  code: string;
  minLength: number;
  error?: string;
  errorField?: AccountField;
  username?: string;
}) {
  const s = text().setup;
  return (
    <Layout title={`${s.title} · ${text().appName}`}>
      <FormCard>
        <p class="eyebrow step">{s.step(2, 2)}</p>
        <h1>{s.title}</h1>
        <p class="muted">{s.accountIntro}</p>
        {error !== undefined && (
          <p class="error" role="alert" id={ERROR_ID}>
            {error}
          </p>
        )}
        <form method="post" action="/setup/account">
          <input type="hidden" name="code" value={code} />
          <label for="username">{s.username}</label>
          <input
            id="username"
            name="username"
            type="text"
            autocomplete="username"
            value={username}
            required
            {...fieldAria(errorField === "username")}
          />
          <label for="password">{s.password}</label>
          <p class="hint" id={PASSWORD_HINT_ID}>
            {s.passwordHint(minLength)}
          </p>
          <SecretInput
            id="password"
            name="password"
            autocomplete="new-password"
            minlength={minLength}
            required
            {...fieldAria(errorField === "password", PASSWORD_HINT_ID)}
          />
          <label for="confirm">{s.confirm}</label>
          <SecretInput
            id="confirm"
            name="confirm"
            autocomplete="new-password"
            minlength={minLength}
            required
            {...fieldAria(errorField === "confirm")}
          />
          <button type="submit">{s.submit}</button>
        </form>
      </FormCard>
      <script type="module" src="/static/reveal.js"></script>
    </Layout>
  );
}
