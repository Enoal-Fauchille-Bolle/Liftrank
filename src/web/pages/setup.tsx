import { strings } from "../strings.ts";
import { Layout } from "./layout.tsx";

export function SetupPage({
  error,
  username = "",
}: {
  error?: string;
  username?: string;
}) {
  const s = strings.setup;
  return (
    <Layout title={`${s.title} · ${strings.appName}`}>
      <h1>{s.title}</h1>
      <p class="muted">{s.intro}</p>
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
          required
        />
        <label for="confirm">{s.confirm}</label>
        <input
          id="confirm"
          name="confirm"
          type="password"
          autocomplete="new-password"
          required
        />
        <button type="submit">{s.submit}</button>
      </form>
    </Layout>
  );
}
