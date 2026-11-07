import { strings } from "../strings.ts";
import { Layout } from "./layout.tsx";

export function LoginPage({
  error,
  username = "",
}: {
  error?: string;
  username?: string;
}) {
  const s = strings.login;
  return (
    <Layout title={`${s.title} · ${strings.appName}`}>
      <h1>{s.title}</h1>
      {error !== undefined && (
        <p class="error" role="alert">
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
        />
        <label for="password">{s.password}</label>
        <input
          id="password"
          name="password"
          type="password"
          autocomplete="current-password"
          required
        />
        <button type="submit">{s.submit}</button>
      </form>
    </Layout>
  );
}
