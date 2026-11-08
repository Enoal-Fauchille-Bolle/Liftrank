import { strings } from "../strings.ts";
import { LockedPlate } from "./emblem.tsx";
import { Layout } from "./layout.tsx";

/** A page that only says one thing: not found, or an error, with its status code. */
export function MessagePage({
  code,
  title,
  message,
}: {
  code: number;
  title: string;
  message: string;
}) {
  return (
    <Layout title={`${title} · ${strings.appName}`} center>
      <div class="lost">
        <LockedPlate size={120} />
        <p class="big-code">{code}</p>
      </div>
      <h1>{title}</h1>
      <p class="muted">{message}</p>
      <a class="button" href="/">
        {strings.notFound.back}
      </a>
    </Layout>
  );
}
