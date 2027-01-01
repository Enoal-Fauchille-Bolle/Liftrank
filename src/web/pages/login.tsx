import { ERROR_ID, fieldAria } from "./fields.ts";
import { FormCard, Layout } from "./layout.tsx";
import { text } from "../language.ts";
import { SecretInput } from "./secret-input.tsx";

/** `invalid` marks both fields when the username and password did not match. */
export function LoginPage({
  error,
  invalid = false,
  username = "",
}: {
  error?: string;
  invalid?: boolean;
  username?: string;
}) {
  const s = text().login;
  return (
    <Layout title={`${s.title} · ${text().appName}`}>
      <FormCard>
        <h1>{s.title}</h1>
        {error !== undefined && (
          <p class="error" role="alert" id={ERROR_ID}>
            {error}
          </p>
        )}
        <form method="post" action="/login">
          <label for="username">{s.username}</label>
          <input
            id="username"
            name="username"
            type="text"
            autocomplete="username"
            value={username}
            required
            {...fieldAria(invalid)}
          />
          <label for="password">{s.password}</label>
          <SecretInput
            id="password"
            name="password"
            autocomplete="current-password"
            required
            {...fieldAria(invalid)}
          />
          <button type="submit">{s.submit}</button>
        </form>
        <p class="form-link">
          <a href="/reset">{s.forgot}</a>
        </p>
      </FormCard>
      <script type="module" src="/static/reveal.js"></script>
    </Layout>
  );
}
