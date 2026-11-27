import { raw } from "hono/html";
import { useContext, type PropsWithChildren } from "hono/jsx";
import { strings } from "../strings.ts";
import { PageContext, THEMES, type Theme } from "../theme.ts";
import { BRAND_PLATE, Emblem, PlateDefs } from "./emblem.tsx";

/** The signed-in pages reachable from the top bar: its links, and the settings icon. */
export type NavPage =
  | "ranking"
  | "history"
  | "sessions"
  | "records"
  | "calculator"
  | "import"
  | "settings";

/** Each link carries a line icon, shown above its label in the phone tab bar. */
const navLinks: readonly {
  page: NavPage;
  href: string;
  label: string;
  icon: string;
}[] = [
  {
    page: "ranking",
    href: "/",
    label: strings.nav.ranking,
    // A trophy.
    icon: "M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8M10 17h4",
  },
  {
    page: "history",
    href: "/history",
    label: strings.nav.history,
    // A rising line chart.
    icon: "M4 4v16h16M7 15l4-4 3 3 5-6M15 8h4v4",
  },
  {
    page: "sessions",
    href: "/sessions",
    label: strings.nav.sessions,
    // A wall calendar with its two rings.
    icon: "M4 6h16v14H4zM4 10h16M8 3v5M16 3v5",
  },
  {
    page: "records",
    href: "/records",
    label: strings.nav.records,
    // A medal on its ribbon.
    icon: "M7 3l3 6M17 3l-3 6M12 9a5.5 5.5 0 1 0 0 11a5.5 5.5 0 1 0 0-11M12 12v5M10 14.5h4",
  },
  {
    page: "calculator",
    href: "/calculator",
    label: strings.nav.calculator,
    // A pocket calculator.
    icon: "M6 3h12a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM8 6h8v3H8zM8.5 13h.01M12 13h.01M15.5 13h.01M8.5 17h.01M12 17h.01M15.5 17h.01",
  },
  {
    page: "import",
    href: "/import",
    label: strings.nav.import,
    // An arrow going down into a tray.
    icon: "M12 3v11M8 10l4 4 4-4M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4",
  },
];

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
              <svg
                viewBox="0 0 24 24"
                width="22"
                height="22"
                aria-hidden="true"
              >
                <path d={link.icon} />
              </svg>
              <span>{link.label}</span>
            </a>
          ))}
        </nav>
        <div class="bar-tools">
          <a
            class="settings-link"
            href="/settings"
            aria-current={current === "settings" ? "page" : undefined}
          >
            {/* A gear: a ring with eight teeth around a hub. */}
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path d="M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6M12 5a7 7 0 1 0 0 14a7 7 0 1 0 0-14M19 12h3M16.95 16.95l2.12 2.12M12 19v3M7.05 16.95l-2.12 2.12M5 12H2M7.05 7.05L4.93 4.93M12 5V2M16.95 7.05l2.12-2.12" />
            </svg>
            <span class="settings-label">{strings.nav.settings}</span>
          </a>
          <form method="post" action="/logout">
            <button type="submit" class="logout">
              {/* A door with an arrow leaving it. */}
              <svg
                viewBox="0 0 24 24"
                width="18"
                height="18"
                aria-hidden="true"
              >
                <path d="M14 4H6v16h8M10 12h10M16 8l4 4-4 4" />
              </svg>
              <span class="logout-label">{strings.nav.logout}</span>
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}

/** Small line icons, drawn in the text colour. */
const THEME_ICONS: Record<Theme, string> = {
  // A screen.
  system: "M3 5h18v11H3zM8 20h8M12 16v4",
  // A sun.
  light:
    "M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4",
  // A crescent moon.
  dark: "M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z",
};

/** A small drawing of a page: the top bar, two cards and a button, in the tile's colours. */
function ThemeMock({ theme }: { theme: "light" | "dark" }) {
  return (
    <span class={`mock mock-${theme}`}>
      <span class="mock-bar" />
      <span class="mock-card" />
      <span class="mock-card" />
      <span class="mock-button" />
    </span>
  );
}

/**
 * Three tiles: follow the device, light or dark, each with a preview of the site in that
 * theme. The device tile shows both, split along a diagonal. The current one is pressed.
 */
export function ThemeSwitch({ anchor }: { anchor?: string }) {
  const { theme, path } = useContext(PageContext);
  return (
    <form
      method="post"
      action={anchor === undefined ? "/theme" : `/theme#${anchor}`}
      class="theme"
      data-swap=""
    >
      <input type="hidden" name="back" value={path} />
      <div role="group" aria-label={strings.theme.label}>
        {THEMES.map((t) => (
          <button
            type="submit"
            name="theme"
            value={t}
            aria-pressed={t === theme ? "true" : "false"}
          >
            <span class="preview" aria-hidden="true">
              {t === "dark" ? null : <ThemeMock theme="light" />}
              {t === "light" ? null : <ThemeMock theme="dark" />}
            </span>
            <span class="tile-name">
              <svg
                viewBox="0 0 24 24"
                width="16"
                height="16"
                aria-hidden="true"
              >
                <path d={THEME_ICONS[t]} />
              </svg>
              {strings.theme[t]}
            </span>
          </button>
        ))}
      </div>
    </form>
  );
}

/** Content of the `color-scheme` meta tag: both themes unless one was picked. */
const SCHEMES: Record<Theme, string> = {
  system: "light dark",
  light: "light",
  dark: "dark",
};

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
  const { theme } = useContext(PageContext);
  return (
    <>
      {raw("<!DOCTYPE html>")}
      <html lang="fr" data-theme={theme === "system" ? undefined : theme}>
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <meta name="color-scheme" content={SCHEMES[theme]} />
          <title>{title}</title>
          <link rel="stylesheet" href="/static/style.css" />
          <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
          <link
            rel="icon"
            href="/favicon-32.png"
            type="image/png"
            sizes="32x32"
          />
          <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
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

/**
 * A left arrow to the previous page. With `history`, the back script returns there the
 * way the browser's Back button does, and `href` is only the fallback.
 */
export function BackLink({
  href,
  label,
  history = false,
}: {
  href: string;
  label: string;
  history?: boolean;
}) {
  return (
    <a
      class="back"
      href={href}
      title={label}
      data-back={history ? "" : undefined}
    >
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
        <path d="M19 12H5M11 6l-6 6 6 6" />
      </svg>
      <span class="visually-hidden">{label}</span>
    </a>
  );
}

/**
 * A plain card around a form; forms have no rank, so no coloured band. A form that
 * sends to `…#id` of its card comes back scrolled to it, its message in view. `order`
 * places the card on a phone, where the two `.columns` merge into one.
 */
export function FormCard({
  children,
  className,
  id,
  order,
}: PropsWithChildren<{
  className?: string;
  id?: string;
  order?: number | undefined;
}>) {
  return (
    <section
      id={id}
      class={className === undefined ? "form-card" : `form-card ${className}`}
      style={order === undefined ? undefined : `--order: ${String(order)}`}
    >
      <div class="form-body">{children}</div>
    </section>
  );
}
