// Builds the demo published on GitHub Pages: a frozen copy of the reading pages
// (Ranking, Progress, Sessions, Records and each exercise) on the invented training of
// `examples/`, in English, as they look the day after its last session. GitHub Pages
// only serves files, so this script runs the app in memory on an in-memory database,
// creates the account, follows every link between those pages and saves each address
// as a file of its own. Links become relative, so the copy works in any folder.
//
// In the copy, Calculate, Data, Settings and Assistant lead to a note that they need a
// running server, the forms that change data are removed ("Edit the ranking", taking an
// exercise out, "Log out"), and a line at the top of each page says it is a demo.
//
// Run from the repository root, after `pnpm install` (with tsx, as the app's pages
// are JSX, which plain `node` cannot read):
//   pnpm exec tsx examples/tools/make-demo.ts [--out dist/pages]
// Writes <out>/demo/ and <out>/index.html, which forwards to demo/. The workflow
// .github/workflows/demo.yml publishes <out>.

import { randomBytes } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { openDatabase } from "../../src/db/client.ts";
import { createApp } from "../../src/web/app.tsx";
import { PasswordTries } from "../../src/web/auth/password-tries.ts";
import { ResetCode } from "../../src/web/auth/reset-code.ts";
import { SetupCode } from "../../src/web/auth/setup-code.ts";
import { LoginThrottle } from "../../src/web/auth/throttle.ts";
import { loadExamples } from "../../src/web/examples.ts";
import { FONT_FILES } from "../../src/web/fonts.ts";
import { LANGUAGE_COOKIE } from "../../src/web/language.ts";

/** The day after the last example session, at noon so every timezone agrees. */
const NOW = new Date("2026-04-25T12:00:00Z");
const SHOWN_DATE = "25 April 2026";
/** Any address will do: the app only compares it with the request's `Origin`. */
const ORIGIN = "http://demo.invalid";
const QUICK_START =
  "https://github.com/Enoal-Fauchille-Bolle/Liftrank#quick-start";
/** Where the pages that need a server lead. */
const SERVER_ONLY = "server-only.html";

const args = process.argv.slice(2);
function option(name: string): string | undefined {
  const at = args.indexOf(name);
  if (at === -1) return undefined;
  const value = args[at + 1];
  if (value === undefined) throw new Error(`${name} expects a value`);
  return value;
}
const OUT = option("--out") ?? "dist/pages";

const database = openDatabase(":memory:");
const { db } = database;
const loaded = loadExamples(db);
if (!loaded.loaded) throw new Error("The examples were not loaded");
const setupCode = new SetupCode();
const app = createApp({
  db,
  setupCode,
  resetCode: new ResetCode(),
  throttle: new LoginThrottle(),
  passwordTries: new PasswordTries(),
  log: () => undefined,
  now: () => NOW,
});

// What @hono/node-server hands to the app for each connection: the app logs its address.
const CONNECTION = {
  incoming: { socket: { remoteAddress: "192.0.2.1", remoteFamily: "IPv4" } },
};

async function request(path: string, init: RequestInit = {}) {
  return app.request(`${ORIGIN}${path}`, init, CONNECTION);
}

// Made at each run: the account lives only as long as the script.
const password = randomBytes(16).toString("hex");
const setup = await request("/setup/account", {
  method: "POST",
  headers: {
    Origin: ORIGIN,
    "Content-Type": "application/x-www-form-urlencoded",
  },
  body: new URLSearchParams({
    code: setupCode.value,
    username: "demo",
    password,
    confirm: password,
  }).toString(),
});
const session = setup.headers.get("set-cookie")?.split(";")[0];
if (setup.status !== 303 || session === undefined) {
  throw new Error(`Account setup failed: ${String(setup.status)}`);
}
const cookie = `${session}; ${LANGUAGE_COOKIE}=en`;

/** A signed-in GET, in English; an error for anything but a page. */
async function get(path: string): Promise<Response> {
  const response = await request(path, { headers: { Cookie: cookie } });
  if (response.status !== 200) {
    throw new Error(`GET ${path}: ${String(response.status)}`);
  }
  return response;
}

/**
 * Replaces every match of `from` in `source`. Fails when there is none, so a change in
 * the app that this copy depends on stops the build instead of publishing a broken demo.
 */
function rewrite(
  source: string,
  from: string | RegExp,
  to: string,
  what: string,
): string {
  const found =
    typeof from === "string" ? source.includes(from) : from.test(source);
  if (!found) {
    throw new Error(`${what}: ${String(from)} not found; update make-demo.ts`);
  }
  return typeof from === "string"
    ? source.replaceAll(from, to)
    : source.replace(new RegExp(from.source, `${from.flags}g`), to);
}

/** The pages copied, with every variant their links reach. */
function isReadingPage(pathname: string): boolean {
  return (
    pathname === "/" ||
    pathname === "/history" ||
    pathname === "/sessions" ||
    /^\/sessions\/\d{4}-\d{2}-\d{2}$/.test(pathname) ||
    pathname === "/records" ||
    pathname.startsWith("/exercise/")
  );
}

/** Files the pages load, saved at their own path. */
function isAsset(pathname: string): boolean {
  return (
    pathname.startsWith("/static/") || /^\/[^/]+\.(svg|png)$/.test(pathname)
  );
}

/** One flat file per address, so every link is a plain file name. */
const files = new Map<string, string>();
const taken = new Map<string, string>();
function fileFor(address: string): string {
  const known = files.get(address);
  if (known !== undefined) return known;
  const url = new URL(address, ORIGIN);
  const query = [...url.searchParams].map(([k, v]) => `${k}-${v}`).join("-");
  const slug = `${decodeURIComponent(url.pathname)}-${query}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const file = `${slug === "" ? "index" : slug}.html`;
  const other = taken.get(file);
  if (other !== undefined) {
    throw new Error(`${address} and ${other} would both be ${file}`);
  }
  taken.set(file, address);
  files.set(address, file);
  return file;
}

/** The same address whatever the order of its query, without its fragment. */
function key(url: URL): string {
  url.searchParams.sort();
  return url.pathname + url.search;
}

const queue: string[] = ["/"];
const assets = new Set<string>();

/**
 * Points every address of the app in `html` to its copy: in attributes, where `&` is
 * written `&amp;`, and in the data of the charts. Reading pages not seen yet are queued.
 */
function relink(html: string): string {
  // A value after `=` (attribute) or `:`, `,`, `[` (JSON), never across a tag.
  return html.replace(
    /([=:,[])"(\/[^"\s<>]*)"/g,
    (_, before: string, raw: string) => {
      const url = new URL(raw.replaceAll("&amp;", "&"), ORIGIN);
      const hash = url.hash;
      if (isAsset(url.pathname)) {
        assets.add(url.pathname);
        return `${before}"${url.pathname.slice(1)}"`;
      }
      if (!isReadingPage(url.pathname)) return `${before}"${SERVER_ONLY}"`;
      const address = key(url);
      if (!files.has(address)) queue.push(address);
      return `${before}"${fileFor(address)}${hash}"`;
    },
  );
}

const NOTE = `Demo: invented training data, frozen on ${SHOWN_DATE}. Calculate, Data, Settings and Assistant need a running server.`;

/** The demo line on top of the page, without the forms that change data. */
function demoPage(html: string, what: string): string {
  // Each form that changes data posts to the server: none can work in a copy.
  let out = rewrite(html, /<form method="post"[\s\S]*?<\/form>/, "", what);
  out = out.replace(/<p class="day-edit-link">[\s\S]*?<\/p>/g, "");
  if (out.includes("<form") || out.includes("edit=1")) {
    throw new Error(`${what}: a form is left; update make-demo.ts`);
  }
  return rewrite(
    out,
    /<main([^>]*)>/,
    `<main$1><p class="demo-note">${NOTE}</p>`,
    what,
  );
}

const demo = join(OUT, "demo");
rmSync(OUT, { recursive: true, force: true });

function save(path: string, data: string | Uint8Array): void {
  const file = join(demo, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, data);
}

fileFor("/");
let home = "";
for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
  const file = fileFor(next);
  const html = demoPage(await (await get(next)).text(), next);
  if (next === "/") home = html;
  save(file, relink(html));
}

// The note the other pages lead to, in the frame of the Ranking page.
const note = `<h1>This page needs a server</h1>
<p>This demo is a frozen copy of the reading pages. Calculate, Data, Settings and Assistant work on a running instance: <a href="${QUICK_START}">try Liftrank with Docker</a>, with the same invented data or your own.</p>`;
let serverOnly = rewrite(
  home,
  /<title>[^<]*<\/title>/,
  "<title>Needs a server · Liftrank</title>",
  "note page",
);
serverOnly = rewrite(
  serverOnly,
  /(<main[^>]*><p class="demo-note">[^<]*<\/p>)[\s\S]*<\/main>/,
  `$1${note}</main>`,
  "note page",
);
serverOnly = serverOnly.replace(/ aria-current="page"/g, "");
save(SERVER_ONLY, relink(serverOnly));

// The stylesheet with the demo line's look, its fonts beside it.
let style = rewrite(
  await (await get("/static/style.css")).text(),
  'url("/static/fonts/',
  'url("fonts/',
  "stylesheet",
);
style += `
/* Demo only (examples/tools/make-demo.ts): the line on top of each page. */
.demo-note {
  margin: 0 0 1rem;
  color: var(--muted);
  font-size: 0.85rem;
  line-height: 1.4;
}
`;
assets.delete("/static/style.css");
save("static/style.css", style);
for (const font of FONT_FILES) {
  const path = `/static/fonts/${font.file}`;
  save(path.slice(1), new Uint8Array(await (await get(path)).arrayBuffer()));
}
for (const path of assets) {
  save(path.slice(1), new Uint8Array(await (await get(path)).arrayBuffer()));
}

// The site's root forwards to the demo, until other pages take it.
writeFileSync(
  join(OUT, "index.html"),
  `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Liftrank demo</title>
    <meta http-equiv="refresh" content="0; url=demo/" />
  </head>
  <body>
    <p><a href="demo/">Open the demo</a></p>
  </body>
</html>
`,
);

database.close();
console.log(
  `Demo written to ${demo}: ${String(files.size)} pages, frozen on ${NOW.toISOString()}`,
);
