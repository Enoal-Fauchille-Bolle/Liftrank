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
      <h1>{strings.appName}</h1>
      <p>{message}</p>
    </Layout>
  );
}
