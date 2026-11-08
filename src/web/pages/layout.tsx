import { raw } from "hono/html";
import type { PropsWithChildren } from "hono/jsx";
import { strings } from "../strings.ts";

/** The signed-in pages reachable from the top bar. */
export type NavPage = "ranking" | "history";

const navLinks: readonly { page: NavPage; href: string; label: string }[] = [
  { page: "ranking", href: "/", label: strings.nav.ranking },
  { page: "history", href: "/history", label: strings.nav.history },
];

function TopBar({ current }: { current: NavPage }) {
  return (
    <header class="bar">
      <div class="bar-inner">
        <a class="brand" href="/">
          {strings.appName}
        </a>
        <nav aria-label={strings.nav.label}>
          {navLinks.map((link) => (
            <a
              href={link.href}
              aria-current={link.page === current ? "page" : undefined}
            >
              {link.label}
            </a>
          ))}
        </nav>
        <form method="post" action="/logout">
          <button type="submit" class="link">
            {strings.nav.logout}
          </button>
        </form>
      </div>
    </header>
  );
}

/**
 * Signed-in pages pass `nav` and get the top bar; the others show the app name above
 * their title instead.
 */
export function Layout({
  title,
  wide = false,
  nav,
  children,
}: PropsWithChildren<{ title: string; wide?: boolean; nav?: NavPage }>) {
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
          {nav !== undefined && <TopBar current={nav} />}
          <main class={wide ? "wide" : undefined}>
            {nav === undefined && <p class="brand">{strings.appName}</p>}
            {children}
          </main>
        </body>
      </html>
    </>
  );
}
