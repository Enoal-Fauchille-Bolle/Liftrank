import { LockedPlate } from "./emblem.tsx";
import { Layout } from "./layout.tsx";
import { text } from "../language.ts";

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
    <Layout title={`${title} · ${text().appName}`} center>
      <div class="lost">
        <LockedPlate size={120} />
        <p class="big-code">{code}</p>
      </div>
      <h1>{title}</h1>
      <p class="muted">{message}</p>
      <a class="button" href="/">
        {text().notFound.back}
      </a>
    </Layout>
  );
}
