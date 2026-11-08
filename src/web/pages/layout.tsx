import { raw } from "hono/html";
import type { PropsWithChildren } from "hono/jsx";
import { strings } from "../strings.ts";
import { Emblem, PlateDefs } from "./emblem.tsx";

/** The signed-in pages reachable from the top bar. */
export type NavPage = "ranking" | "history";

const navLinks: readonly { page: NavPage; href: string; label: string }[] = [
  { page: "ranking", href: "/", label: strings.nav.ranking },
  { page: "history", href: "/history", label: strings.nav.history },
];

/** The app's mark: a gold plate, fixed, so it does not follow the rank scale. */
const BRAND_PLATE = { color: "#d4a017", dots: 3 };

function Brand({ href }: { href?: string }) {
  const plate = <Emblem rank="" emblem={BRAND_PLATE} size={22} />;
  return href === undefined ? (
    <span class="brand">
      {plate}
      {strings.appName}
    </span>
  ) : (
    <a class="brand" href={href}>
      {plate}
      {strings.appName}
    </a>
  );
}

function TopBar({ current }: { current: NavPage }) {
  return (
    <header class="bar">
      <div class="bar-inner">
        <Brand href="/" />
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

/** The bar of signed-out pages: the app name alone, centred. */
function SoloBar() {
  return (
    <header class="bar solo">
      <div class="bar-inner">
        <Brand />
      </div>
    </header>
  );
}

/**
 * Signed-in pages pass `nav` and get the top bar with the whole width. The others get
 * the app name alone and a narrow column, centred when `center` is set.
 */
export function Layout({
  title,
  nav,
  center = false,
  children,
}: PropsWithChildren<{ title: string; nav?: NavPage; center?: boolean }>) {
  const narrow = center ? "narrow center" : "narrow";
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
          <PlateDefs />
          {nav === undefined ? <SoloBar /> : <TopBar current={nav} />}
          <main class={nav === undefined ? narrow : undefined}>{children}</main>
        </body>
      </html>
    </>
  );
}

/** A form card with the knurled strip along its top edge. */
export function FormCard({ children }: PropsWithChildren) {
  return (
    <section class="form-card">
      <div class="knurl" aria-hidden="true"></div>
      <div class="form-body">{children}</div>
    </section>
  );
}
