import { raw } from "hono/html";
import type { PropsWithChildren } from "hono/jsx";

export function Layout({
  title,
  wide = false,
  children,
}: PropsWithChildren<{ title: string; wide?: boolean }>) {
  return (
    <>
      {raw("<!DOCTYPE html>")}
      <html lang="fr">
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <meta name="color-scheme" content="light dark" />
          <title>{title}</title>
          <link rel="stylesheet" href="/static/style.css" />
        </head>
        <body>
          <main class={wide ? "wide" : undefined}>{children}</main>
        </body>
      </html>
    </>
  );
}
