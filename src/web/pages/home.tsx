import { strings } from "../strings.ts";
import { Layout } from "./layout.tsx";

export function HomePage({ username }: { username: string }) {
  const s = strings.home;
  return (
    <Layout title={`${s.title} · ${strings.appName}`}>
      <h1>{strings.appName}</h1>
      <p>{s.welcome(username)}</p>
      <p class="muted">{s.empty}</p>
      <form method="post" action="/logout">
        <button type="submit" class="secondary">
          {s.logout}
        </button>
      </form>
    </Layout>
  );
}
