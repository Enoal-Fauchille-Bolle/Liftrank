import { strings } from "../strings.ts";
import { Layout } from "./layout.tsx";

/** Step 1: the setup code alone. */
export function SetupCodePage({ error }: { error?: string }) {
  const s = strings.setup;
  return (
    <Layout title={`${s.title} · ${strings.appName}`}>
      <h1>{s.title}</h1>
      <p class="muted">{s.codeIntro}</p>
      {error !== undefined && (
        <p class="error" role="alert">
          {error}
        </p>
      )}
      <form method="post" action="/setup">
        <label for="code">{s.code}</label>
        <input
          id="code"
          name="code"
          type="text"
          autocomplete="off"
          autocapitalize="characters"
          spellcheck={false}
          required
        />
        <button type="submit">{s.codeSubmit}</button>
      </form>
    </Layout>
  );
}

/**
 * Step 2: username and password. The accepted code travels in a hidden field and is
 * checked again on submit. `minlength` stops a short password in the browser, so the
 * form is not sent back empty; the server checks the length too.
 */
export function SetupAccountPage({
  code,
  minLength,
  error,
  username = "",
}: {
  code: string;
  minLength: number;
  error?: string;
  username?: string;
}) {
  const s = strings.setup;
  return (
    <Layout title={`${s.title} · ${strings.appName}`}>
      <h1>{s.title}</h1>
      <p class="muted">{s.accountIntro}</p>
      {error !== undefined && (
        <p class="error" role="alert">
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
        />
        <label for="password">{s.password}</label>
        <input
          id="password"
          name="password"
          type="password"
          autocomplete="new-password"
          minlength={minLength}
          required
        />
        <label for="confirm">{s.confirm}</label>
        <input
          id="confirm"
          name="confirm"
          type="password"
          autocomplete="new-password"
          minlength={minLength}
          required
        />
        <button type="submit">{s.submit}</button>
      </form>
    </Layout>
  );
}
