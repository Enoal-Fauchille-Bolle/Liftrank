import { strings } from "../strings.ts";
import { Layout } from "./layout.tsx";

/** A page that only says one thing: not found, or an error. */
export function MessagePage({
  title,
  message,
}: {
  title: string;
  message: string;
}) {
  return (
    <Layout title={`${title} · ${strings.appName}`}>
      <h1>{title}</h1>
      <p>{message}</p>
      <p>
        <a href="/">{strings.notFound.back}</a>
      </p>
    </Layout>
  );
}
