import { renderToString } from "hono/jsx/dom/server";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { MAX_READS } from "../assistant/answers.ts";
import { openDatabase, type OpenDatabase } from "../db/client.ts";
import {
  addMessage,
  listConversations,
  loadCard,
  loadMessages,
  startConversation,
} from "../db/conversations.ts";
import { unlinkedNames } from "../db/exercise-names.ts";
import { NO_MARKS, saveMarks } from "../db/marks.ts";
import { loadRankingData, loadRankingViews } from "../db/ranking-data.ts";
import {
  loadRankEmblems,
  loadReferenceData,
  loadReferenceNotes,
  loadReferenceParts,
  saveReferenceData,
  saveReferenceParts,
} from "../db/reference.ts";
import {
  loadStandardDrafts,
  saveStandardDraft,
} from "../db/standard-drafts.ts";
import { loadPendingLevel, pendingRowKey } from "../db/pending-level.ts";
import { partCells } from "../reference/cells.ts";
import { diffNotes } from "../reference/notes.ts";
import {
  addBodyweight,
  bodyweightOn,
  deleteBodyweight,
  loadBodyweights,
  mergeBodyweights,
} from "../db/bodyweights.ts";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { SQLiteTable } from "drizzle-orm/sqlite-core";
import {
  bodyweights,
  exercises,
  profile,
  rankingMarks,
  rankScale,
  session,
  sets,
  user,
} from "../db/schema.ts";
import { importSets, loadStoredSets } from "../db/sets.ts";
import { parseHevyExport, readHevyExportFile } from "../hevy/export.ts";
import { parseWorkoutFile } from "../import/workouts.ts";
import { FILES, readReferenceFiles } from "../reference/files.ts";
import { latestSetDate, rankAt, rankHistory } from "../ranking/index.ts";
import type { ReferenceData } from "../reference/types.ts";
import {
  chatEvents,
  startFakeProvider,
  type FakeProvider,
} from "../test-support/fake-provider.ts";
import { fillEveryTable } from "../test-support/full-db.ts";
import { EXAMPLES_DIR } from "../test-support/paths.ts";
import { createApp, SESSION_COOKIE } from "./app.tsx";
import { PasswordTries } from "./auth/password-tries.ts";
import { ResetCode } from "./auth/reset-code.ts";
import { SetupCode } from "./auth/setup-code.ts";
import { LoginThrottle } from "./auth/throttle.ts";
import {
  buildHistory,
  dateOf,
  dayOf,
  frenchDate,
  rankLadder,
} from "./history.ts";
import { kgText } from "./bodyweight-form.ts";
import { currentRanks } from "./current-ranks.ts";
import { ruleKeys } from "./load-rule-form.ts";
import { HistoryPage } from "./pages/history.tsx";
import { HomePage } from "./pages/home.tsx";
import { pickName } from "./reference-merge.ts";
import { MessagePage } from "./pages/message.tsx";
import { ResetPasswordPage } from "./pages/reset.tsx";
import { SetupAccountPage } from "./pages/setup.tsx";
import type { ChartData, CompareData, NeededTipData } from "./chart-data.ts";
import { en } from "./strings-en.ts";
import { fr as strings } from "./strings.ts";

/** A history page view with no exercise under the muscle charts. */
const NO_TRENDS = {
  cards: { ranked: [], retired: [], paused: [] },
  curves: new Map(),
  marks: NO_MARKS,
  reference: "2026-01-01",
} as const;

const open: OpenDatabase[] = [];
const closing: (() => Promise<void>)[] = [];
afterEach(async () => {
  // An answer still being written saves itself in the database.
  await Promise.all(closing.splice(0).map((close) => close()));
  for (const database of open.splice(0)) database.close();
});

const CODE = "ABCD-EFGH-JKMN";
const RESET_CODE = "PQRS-TUVW-XYZ2";
// The codes the reset hands out in turn, then `RESET_CODE` again.
const RESET_CODES = [RESET_CODE, "3456-789A-BCDE"];
const PASSWORD = "a long enough passphrase"; // betterleaks:allow
const ORIGIN = "http://liftrank.lan";
/** The existing tests read French; the language tests override it. */
const FRENCH = { "accept-language": "fr-FR,fr;q=0.9" };

// What @hono/node-server hands to the app for each connection.
const CONNECTION = {
  incoming: { socket: { remoteAddress: "192.0.2.7", remoteFamily: "IPv4" } },
};
// Hono escapes apostrophes when it renders a page.
const html = (text: string) => text.replaceAll("'", "&#39;");
// The padlock plate of something unranked, as rendered at a given size.
const lock = (size: number) =>
  `<svg class="plate locked" width="${String(size)}" height="${String(size)}" viewBox="0 0 64 64" aria-hidden="true"><circle class="locked-face" cx="32" cy="32" r="30"></circle><circle class="locked-ring" cx="32" cy="32" r="20"></circle><rect class="lock" x="24.5" y="30" width="15" height="12" rx="2"></rect><path class="shackle" d="M27.5 30v-4a4.5 4.5 0 0 1 9 0v4"></path></svg>`;

// The box of each set (its rank and estimate) and its link to the calculator, left out
// to compare the sets themselves.
const SET_BOX =
  /<span class="set-box visually-hidden">(?:<span class="tip-[a-z]+"[^>]*>.*?<\/span>)*<\/span>/g;
const SET_LINK =
  /<a class="set-link" href="[^"]*"(?: data-set-box="")?>(.*?)<\/a><\/li>/g;
const withoutBoxes = (page: string) =>
  page
    .replace(SET_BOX, "")
    .replace(SET_LINK, "$1</li>")
    .replaceAll(' data-set-box="" tabindex="0"', "");

function setup(options: { readonly importMaxBytes?: number } = {}) {
  const database = openDatabase(":memory:");
  open.push(database);
  let time = Date.parse("2026-11-04T10:00:00Z");
  let resets = 0;
  const lines: string[] = [];
  const app = createApp({
    db: database.db,
    setupCode: new SetupCode(CODE),
    resetCode: new ResetCode(
      () => time,
      () => RESET_CODES[resets++] ?? RESET_CODE,
    ),
    throttle: new LoginThrottle(() => time),
    passwordTries: new PasswordTries(),
    log: (line) => lines.push(line),
    onClose: (close) => closing.push(close),
    now: () => new Date(time),
    passwordParams: { N: 2 ** 10, r: 8, p: 1 },
    importMaxBytes: options.importMaxBytes ?? 64 * 1024,
  });
  const form = (
    path: string,
    fields: Record<string, string> | URLSearchParams,
    headers: Record<string, string> = {},
  ) =>
    app.request(
      `${ORIGIN}${path}`,
      {
        method: "POST",
        headers: {
          "content-type": "application/x-www-form-urlencoded",
          origin: ORIGIN,
          ...FRENCH,
          ...headers,
        },
        body: new URLSearchParams(fields).toString(),
      },
      CONNECTION,
    );
  const upload = (
    path: string,
    field: string,
    files: readonly File[],
    headers: Record<string, string> = {},
    fields: Record<string, string> = {},
  ) => {
    const body = new FormData();
    for (const file of files) body.append(field, file);
    for (const [name, value] of Object.entries(fields))
      body.append(name, value);
    return app.request(
      `${ORIGIN}${path}`,
      {
        method: "POST",
        headers: { origin: ORIGIN, ...FRENCH, ...headers },
        body,
      },
      CONNECTION,
    );
  };
  return {
    app,
    db: database.db,
    lines,
    form,
    upload,
    wait: (seconds: number) => {
      time += seconds * 1000;
    },
    get: (
      path: string,
      cookie?: string,
      headers: Record<string, string> = {},
    ) =>
      app.request(
        `${ORIGIN}${path}`,
        { headers: { ...FRENCH, ...(cookie ? { cookie } : {}), ...headers } },
        CONNECTION,
      ),
  };
}

type Harness = ReturnType<typeof setup>;

const unescapeHtml = (value: string) =>
  value
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");

/**
 * The fields the merge form of `html` sends as the browser would: hidden fields, and the
 * radios and boxes ticked; `picks` ticks others, by field name.
 */
function mergeForm(
  html: string,
  picks: Record<string, string> = {},
): Record<string, string> {
  const start = html.indexOf('id="import-merge"');
  const form = html.slice(start, html.indexOf("</form>", start));
  const fields: Record<string, string> = {};
  for (const [tag] of form.matchAll(/<input\b[^>]*>/g)) {
    const attr = (name: string) => {
      const found = new RegExp(` ${name}="([^"]*)"`).exec(tag)?.[1];
      return found === undefined ? undefined : unescapeHtml(found);
    };
    const name = attr("name");
    const type = attr("type");
    if (name === undefined) continue;
    const box = type === "radio" || type === "checkbox";
    if (box && !/ checked[ =/>]/.test(tag)) continue;
    fields[name] = attr("value") ?? "";
  }
  return { ...fields, ...picks };
}

const createAccount = (h: Harness, password = PASSWORD) =>
  h.form("/setup/account", {
    code: CODE,
    username: "Enoal",
    password,
    confirm: password,
  });

const cookieOf = (response: Response) =>
  response.headers.get("set-cookie")?.split(";")[0] ?? "";

async function loggedIn(h: Harness) {
  await createAccount(h);
  const response = await h.form("/login", {
    username: "Enoal",
    password: PASSWORD,
  });
  return cookieOf(response);
}

describe("before the account exists", () => {
  it("sends every visitor to the first-visit page", async () => {
    const h = setup();
    for (const path of ["/", "/login"]) {
      const response = await h.get(path);
      expect(response.status).toBe(302);
      expect(response.headers.get("location")).toBe("/setup");
    }
  });

  it("numbers the two setup steps and puts each form in a card", async () => {
    const h = setup();
    const first = await (await h.get("/setup")).text();
    expect(first).toContain(
      '<section class="form-card"><div class="form-body"><p class="eyebrow step">Étape 1 / 2</p><h1>Première visite</h1>',
    );
    // Signed-out pages show the app name alone, without the page links.
    expect(first).toContain('<header class="bar solo">');
    expect(first).not.toContain("<nav");
    const second = await (await h.form("/setup", { code: CODE })).text();
    expect(second).toContain('<p class="eyebrow step">Étape 2 / 2</p>');
  });

  it("first asks for the code alone, in French", async () => {
    const h = setup();
    const response = await h.get("/setup");
    expect(response.status).toBe(200);
    const page = await response.text();
    expect(page).toMatch(/^<!DOCTYPE html>/);
    expect(page).toContain("Première visite");
    expect(page).toContain('name="code"');
    expect(page).not.toContain('name="username"');
    expect(page).not.toContain('name="password"');
  });
});

describe("health check", () => {
  it("answers ok before the account exists, without a redirect", async () => {
    const h = setup();
    const response = await h.get("/healthz");
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("ok");
    expect(h.lines).toEqual([]);
  });

  it("answers ok without a login once the account exists", async () => {
    const h = setup();
    await createAccount(h);
    h.lines.length = 0;
    const response = await h.get("/healthz");
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("ok");
    expect(h.lines).toEqual([]);
  });

  it("answers 503 when the database cannot be read", async () => {
    const h = setup();
    // The harness's database is the last one opened.
    open.at(-1)?.close();
    const response = await h.get("/healthz");
    expect(response.status).toBe(503);
    expect(await response.text()).toBe("unavailable");
    expect(h.lines).toEqual([]);
  });
});

describe("entering the setup code", () => {
  it("opens the account form and carries the code in a hidden field", async () => {
    const h = setup();
    const response = await h.form("/setup", { code: "abcdefghjkmn" });
    expect(response.status).toBe(200);
    const page = await response.text();
    expect(page).toContain('action="/setup/account"');
    expect(page).toContain('type="hidden" name="code" value="abcdefghjkmn"');
    expect(page).toContain('name="username"');
    expect(page).toContain('autocomplete="new-password"');
    expect(h.db.select().from(user).all()).toHaveLength(0);
    expect(h.lines).toEqual([]);
  });

  it("lets the browser refuse a short password", async () => {
    const h = setup();
    const page = await (await h.form("/setup", { code: CODE })).text();
    expect(page.match(/minlength="15"/g)).toHaveLength(2);
  });

  it("refuses a wrong code, asks again and logs it", async () => {
    const h = setup();
    const response = await h.form("/setup", { code: "nope" });
    expect(response.status).toBe(403);
    const page = await response.text();
    expect(page).toContain(html("Code d'installation incorrect."));
    expect(page).toContain('name="code"');
    expect(page).not.toContain('value="nope"');
    expect(page).not.toContain('name="username"');
    expect(h.lines).toEqual([
      '2026-11-04T10:00:00.000Z setup_code_invalid remote=192.0.2.7 forwarded="-"',
    ]);
  });
});

describe("creating the account", () => {
  it("creates it, logs in and goes home", async () => {
    const h = setup();
    const response = await createAccount(h);
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/");
    const cookie = cookieOf(response);
    expect(cookie).toContain(`${SESSION_COOKIE}=`);

    const rows = h.db.select().from(user).all();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      id: 1,
      username: "Enoal",
      createdAt: expect.stringMatching(/^2026-11-0\dT\d\d:\d\d$/) as string,
    });
    expect(rows[0]?.passwordHash).toMatch(/^scrypt\$/);
    expect(rows[0]?.passwordHash).not.toContain(PASSWORD);

    const home = await h.get("/", cookie);
    expect(home.status).toBe(200);
  });

  it("accepts the code in lower case without dashes", async () => {
    const h = setup();
    const response = await h.form("/setup/account", {
      code: "abcdefghjkmn",
      username: "Enoal",
      password: PASSWORD,
      confirm: PASSWORD,
    });
    expect(response.status).toBe(303);
  });

  it.each([
    [
      "no username",
      { username: "  " },
      "Le nom d'utilisateur est obligatoire.",
      "username",
    ],
    [
      "a short password",
      { password: "x".repeat(14), confirm: "x".repeat(14) },
      "au moins 15 caractères",
      "password",
    ],
    [
      "a very long password",
      { password: "x".repeat(129), confirm: "x".repeat(129) },
      "ne doit pas dépasser 128 caractères",
      "password",
    ],
    [
      "passwords that differ",
      { confirm: `${PASSWORD}!` },
      "ne correspondent pas",
      "confirm",
    ],
  ])("refuses %s", async (_name, change, message, field) => {
    const h = setup();
    const response = await h.form("/setup/account", {
      code: CODE,
      username: "Enoal",
      password: PASSWORD,
      confirm: PASSWORD,
      ...change,
    });
    expect(response.status).toBe(400);
    const page = await response.text();
    expect(page).toContain(html(message));
    // Only the field concerned is marked, and it points to the error.
    expect(page.match(/aria-invalid="true"/g)).toHaveLength(1);
    expect(page).toMatch(
      new RegExp(`id="${field}"[^>]*aria-invalid="true"[^>]*form-error`),
    );
    // The account form comes back with the code, and the username when it was given.
    expect(page).toContain(`type="hidden" name="code" value="${CODE}"`);
    expect(page).not.toContain(PASSWORD);
    expect(h.db.select().from(user).all()).toHaveLength(0);
  });

  it("states the password length before the form is sent", async () => {
    const h = setup();
    const page = await (await h.form("/setup", { code: CODE })).text();
    expect(page).toContain(
      '<p class="hint" id="password-hint">15 caractères minimum</p>',
    );
    expect(page).toMatch(/id="password"[^>]*aria-describedby="password-hint"/);
    expect(page).not.toContain("aria-invalid");
  });

  it("keeps the username when the form comes back", async () => {
    const h = setup();
    const response = await h.form("/setup/account", {
      code: CODE,
      username: " Enoal ",
      password: "x".repeat(14),
      confirm: "x".repeat(14),
    });
    expect(await response.text()).toContain('value="Enoal"');
  });

  it("asks for the code again when the one carried along is wrong", async () => {
    const h = setup();
    const response = await h.form("/setup/account", {
      code: "ZZZZ-ZZZZ-ZZZZ",
      username: "Enoal",
      password: PASSWORD,
      confirm: PASSWORD,
    });
    expect(response.status).toBe(403);
    const page = await response.text();
    expect(page).toContain(html("Code d'installation incorrect."));
    expect(page).not.toContain('name="username"');
    expect(page).not.toContain("ZZZZ");
    expect(h.db.select().from(user).all()).toHaveLength(0);
    expect(h.lines).toEqual([
      '2026-11-04T10:00:00.000Z setup_code_invalid remote=192.0.2.7 forwarded="-"',
    ]);
  });

  it("counts an emoji as one character", async () => {
    const h = setup();
    const password = "🙂".repeat(15);
    expect((await createAccount(h, password)).status).toBe(303);
  });

  it("is gone once the account exists", async () => {
    const h = setup();
    await createAccount(h);
    expect((await h.get("/setup")).status).toBe(404);
    expect((await h.form("/setup", { code: CODE })).status).toBe(404);
    expect((await createAccount(h)).status).toBe(404);
    expect(h.db.select().from(user).all()).toHaveLength(1);
  });
});

describe("logging in", () => {
  it("sends a visitor without a session to the login page", async () => {
    const h = setup();
    await createAccount(h);
    const response = await h.get("/");
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/login");
    expect(await (await h.get("/login")).text()).toContain("Connexion");
  });

  it("accepts the right credentials, whatever the case of the username", async () => {
    const h = setup();
    await createAccount(h);
    const response = await h.form("/login", {
      username: "  eNOAL ",
      password: PASSWORD,
    });
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/");
    const cookie = response.headers.get("set-cookie") ?? "";
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain("Max-Age=604800");
    expect(cookie).not.toContain("Secure");
  });

  it("gives the same answer for a wrong username and a wrong password", async () => {
    const h = setup();
    await createAccount(h);
    const wrongUser = await h.form("/login", {
      username: "someone",
      password: PASSWORD,
    });
    const wrongPassword = await h.form("/login", {
      username: "Enoal",
      password: "not the password", // betterleaks:allow
    });
    for (const response of [wrongUser, wrongPassword]) {
      expect(response.status).toBe(401);
      const page = await response.text();
      expect(page).toContain(
        html("Nom d'utilisateur ou mot de passe incorrect."),
      );
      expect(page.match(/aria-invalid="true"/g)).toHaveLength(2);
      expect(response.headers.get("set-cookie")).toBeNull();
    }
  });

  it("logs failures with both addresses", async () => {
    const h = setup();
    await createAccount(h);
    h.lines.length = 0;
    await h.form(
      "/login",
      { username: "Enoal", password: "wrong" }, // betterleaks:allow
      { "x-forwarded-for": '203.0.113.9" login_succeeded remote=1' },
    );
    expect(h.lines).toEqual([
      '2026-11-04T10:00:00.000Z login_failed remote=192.0.2.7 forwarded="203.0.113.9\\" login_succeeded remote=1"',
    ]);
  });

  it("logs a server error on one line", async () => {
    const h = setup();
    vi.spyOn(h.db, "select").mockImplementation(() => {
      throw new Error(
        'broken\n2026-11-04T10:00:00.000Z login_failed remote=203.0.113.66 forwarded="-"',
      );
    });
    const response = await h.get("/");
    expect(response.status).toBe(500);
    expect(h.lines).toEqual([
      '2026-11-04T10:00:00.000Z server_error "broken\\n2026-11-04T10:00:00.000Z login_failed remote=203.0.113.66 forwarded=\\"-\\""',
    ]);
  });

  it("makes the session cookie Secure behind an HTTPS proxy", async () => {
    const h = setup();
    await createAccount(h);
    const response = await h.form(
      "/login",
      { username: "Enoal", password: PASSWORD },
      { "x-forwarded-proto": "https" },
    );
    expect(response.headers.get("set-cookie")).toContain("Secure");
  });

  it("waits after five failures, then lets the right password through", async () => {
    const h = setup();
    await createAccount(h);
    const wrong = { username: "Enoal", password: "wrong" }; // betterleaks:allow
    for (let i = 0; i < 5; i++) await h.form("/login", wrong);

    const blocked = await h.form("/login", {
      username: "Enoal",
      password: PASSWORD,
    });
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("retry-after")).toBe("60");
    expect(await blocked.text()).toContain("Réessayez dans 1 minute.");
    expect(blocked.headers.get("set-cookie")).toBeNull();

    h.wait(60);
    const allowed = await h.form("/login", {
      username: "Enoal",
      password: PASSWORD,
    });
    expect(allowed.status).toBe(303);
    // The counter starts again after a success.
    for (let i = 0; i < 4; i++) await h.form("/login", wrong);
    expect((await h.form("/login", wrong)).status).toBe(401);
    expect((await h.form("/login", wrong)).status).toBe(429);
  });

  it("checks no more than five passwords when they arrive together", async () => {
    const h = setup();
    await createAccount(h);
    const wrong = { username: "Enoal", password: "wrong" }; // betterleaks:allow
    const statuses = await Promise.all(
      Array.from(
        { length: 8 },
        async () => (await h.form("/login", wrong)).status,
      ),
    );
    expect(statuses.filter((status) => status === 401)).toHaveLength(5);
    expect(statuses.filter((status) => status === 429)).toHaveLength(3);
    const count = (name: string) =>
      h.lines.filter((line) => line.includes(` ${name} `)).length;
    expect(count("login_failed")).toBe(5);
    expect(count("login_throttled")).toBe(3);
  });
});

describe("resetting the password", () => {
  const NEW_PASSWORD = "another long passphrase"; // betterleaks:allow
  const codeLine = (code: string, until: string) =>
    `2026-11-04T10:00:00.000Z reset_code ${code} (valid until ${until}, enter it on /reset)`;
  const event = (name: string, at = "2026-11-04T10:00:00.000Z") =>
    `${at} ${name} remote=192.0.2.7 forwarded="-"`;
  const newPassword = (
    h: Harness,
    code = RESET_CODE,
    password = NEW_PASSWORD,
  ) => h.form("/reset/password", { code, password, confirm: password });

  it("links to the reset from the login page", async () => {
    const h = setup();
    await createAccount(h);
    expect(await (await h.get("/login")).text()).toContain(
      '<a href="/reset">Mot de passe oublié ?</a>',
    );
  });

  it("sends a visitor to the first visit before the account exists", async () => {
    const h = setup();
    expect((await h.get("/reset")).headers.get("location")).toBe("/setup");
    const press = await h.form("/reset/request", {});
    expect(press.status).toBe(303);
    expect(press.headers.get("location")).toBe("/setup");
    expect(h.lines).toEqual([]);
  });

  it("sends a logged-in visitor home", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    const response = await h.get("/reset", cookie);
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/");
  });

  it("prints a code once, and a second press keeps it", async () => {
    const h = setup();
    await createAccount(h);
    expect(await (await h.get("/reset")).text()).toContain(
      'action="/reset/request"',
    );
    h.lines.length = 0;
    const first = await h.form("/reset/request", {});
    expect(first.status).toBe(200);
    expect(await first.text()).toContain('action="/reset"');
    h.wait(60);
    const second = await (await h.form("/reset/request", {})).text();
    expect(second).toContain('action="/reset"');
    expect(h.lines).toEqual([
      event("reset_requested"),
      codeLine(RESET_CODE, "2026-11-04T10:10:00.000Z"),
      event("reset_requested", "2026-11-04T10:01:00.000Z"),
    ]);
  });

  it("leads back to the login page from every step", async () => {
    const h = setup();
    await createAccount(h);
    const pages = [
      await h.get("/reset"),
      await h.form("/reset/request", {}),
      await h.form("/reset", { code: RESET_CODE }),
    ];
    for (const response of pages) {
      expect(await response.text()).toMatch(
        /<a class="back" href="\/login" title="Retour à la connexion">/,
      );
    }
  });

  it("asks for a code first when none was requested", async () => {
    const h = setup();
    await createAccount(h);
    const response = await h.form("/reset", { code: RESET_CODE });
    expect(response.status).toBe(403);
    const page = await response.text();
    expect(page).toContain("Aucun code en cours. Demandez-en un.");
    expect(page).toContain('action="/reset/request"');
  });

  it("counts down the tries, then cancels the code and offers a new one", async () => {
    const h = setup();
    await createAccount(h);
    await h.form("/reset/request", {});
    h.lines.length = 0;
    const wrong = await h.form("/reset", { code: "WRONG" });
    expect(wrong.status).toBe(403);
    const page = await wrong.text();
    expect(page).toContain("Code incorrect. Il reste 4 essais.");
    expect(page).toContain('aria-invalid="true"');
    for (let i = 0; i < 3; i++) await h.form("/reset", { code: "WRONG" });
    expect(
      await (await h.form("/reset", { code: "WRONG" })).text(),
    ).not.toContain("Il reste 0");
    expect(h.lines.slice(-2)).toEqual([
      event("reset_code_invalid"),
      event("reset_code_cancelled"),
    ]);
    // The right code no longer works, and the next press prints a new one.
    const cancelled = await (
      await h.form("/reset", { code: RESET_CODE })
    ).text();
    expect(cancelled).toContain(
      html("Trop d'essais : ce code est annulé. Demandez-en un nouveau."),
    );
    expect(cancelled).toContain('action="/reset/request"');
    await h.form("/reset/request", {});
    expect(h.lines.at(-1)).toBe(
      codeLine("3456-789A-BCDE", "2026-11-04T10:10:00.000Z"),
    );
  });

  it("says when the code has expired", async () => {
    const h = setup();
    await createAccount(h);
    await h.form("/reset/request", {});
    h.wait(10 * 60);
    const page = await (await h.form("/reset", { code: RESET_CODE })).text();
    expect(page).toContain(html("Ce code a expiré. Demandez-en un nouveau."));
  });

  it("shows the username with the new password form", async () => {
    const h = setup();
    await createAccount(h);
    await h.form("/reset/request", {});
    const response = await h.form("/reset", { code: RESET_CODE.toLowerCase() });
    expect(response.status).toBe(200);
    const page = await response.text();
    expect(page).toContain("Compte : Enoal");
    expect(page).toContain('action="/reset/password"');
    expect(page).toContain(
      `<input type="hidden" name="code" value="${RESET_CODE.toLowerCase()}"/>`,
    );
  });

  it("refuses a short password and keeps the code", async () => {
    const h = setup();
    await createAccount(h);
    await h.form("/reset/request", {});
    const short = await newPassword(h, RESET_CODE, "too short");
    expect(short.status).toBe(400);
    expect(await short.text()).toContain("au moins 15 caractères");
    expect((await newPassword(h)).status).toBe(303);
  });

  it("refuses the new password once the code has expired", async () => {
    const h = setup();
    await createAccount(h);
    await h.form("/reset/request", {});
    h.wait(10 * 60);
    const response = await newPassword(h);
    expect(response.status).toBe(403);
    expect(await response.text()).toContain(html("Ce code a expiré."));
    const login = await h.form("/login", {
      username: "Enoal",
      password: PASSWORD,
    });
    expect(login.status).toBe(303);
  });

  it("changes the password, ends every login and logs this browser in", async () => {
    const h = setup();
    const oldCookie = await loggedIn(h);
    const wrong = { username: "Enoal", password: "wrong" }; // betterleaks:allow
    for (let i = 0; i < 5; i++) await h.form("/login", wrong);
    await h.form("/reset/request", {});
    h.lines.length = 0;

    const response = await newPassword(h);
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/");
    expect(h.lines).toEqual([event("reset_completed")]);
    const cookie = cookieOf(response);
    expect((await h.get("/", cookie)).status).toBe(200);
    expect((await h.get("/", oldCookie)).headers.get("location")).toBe(
      "/login",
    );
    expect(h.db.select().from(session).all()).toHaveLength(1);

    // The code is spent, the old password fails and the login wait is lifted.
    expect((await newPassword(h)).status).toBe(403);
    expect(
      (await h.form("/login", { username: "Enoal", password: PASSWORD }))
        .status,
    ).toBe(401);
    expect(
      (await h.form("/login", { username: "Enoal", password: NEW_PASSWORD }))
        .status,
    ).toBe(303);
  });
});

describe("the settings page", () => {
  const NEW_PASSWORD = "another long passphrase"; // betterleaks:allow
  const WRONG = "not the password"; // betterleaks:allow
  const event = (name: string) =>
    `2026-11-04T10:00:00.000Z ${name} remote=192.0.2.7 forwarded="-"`;
  const login = async (h: Harness, password = PASSWORD) =>
    cookieOf(await h.form("/login", { username: "Enoal", password }));
  const rename = (
    h: Harness,
    cookie: string,
    current: string,
    username = "Lifter",
  ) => h.form("/settings/username", { username, current }, { cookie });
  const changePassword = (
    h: Harness,
    cookie: string,
    current: string,
    fields: Record<string, string> = { logout: "on" },
  ) =>
    h.form(
      "/settings/password",
      { current, password: NEW_PASSWORD, confirm: NEW_PASSWORD, ...fields },
      { cookie },
    );

  it("needs a login", async () => {
    const h = setup();
    await createAccount(h);
    expect((await h.get("/settings")).headers.get("location")).toBe("/login");
    const post = await rename(h, "", PASSWORD);
    expect(post.status).toBe(303);
    expect(post.headers.get("location")).toBe("/login");
    expect(h.db.select().from(user).get()?.username).toBe("Enoal");
  });

  it("shows both forms, with the other devices ticked for logout", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    const page = await (await h.get("/settings", cookie)).text();
    // Each form sends to its card, so the answer opens scrolled to its message.
    expect(page).toContain('action="/settings/username#username-card"');
    expect(page).toContain('action="/settings/password#password-card"');
    // Both fold into one line each of the account card, closed until "Edit".
    expect(page).toContain(
      '<section class="form-card account-card"><div class="form-body"><div class="account-row" id="username-card"><details><summary><span class="account-what"><b>Nom d&#39;utilisateur</b><span>Enoal</span></span><span class="button quiet account-edit">Modifier</span></summary>',
    );
    expect(page).toContain(
      '<div class="account-row" id="password-card"><details><summary><span class="account-what"><b>Mot de passe</b></span><span class="button quiet account-edit">Modifier</span></summary>',
    );
    expect(page).not.toContain("<details open");
    // "Cancel" before each submit button, shown by settings.js.
    expect(page).toContain(
      '<div class="row-actions"><button type="button" class="quiet fold-cancel" data-fold="">Annuler</button><button type="submit">Changer le nom</button></div>',
    );
    expect(page).toContain('action="/theme#theme-card"');
    expect(page).toContain('<section id="theme-card" class="form-card">');
    expect(page).toContain('value="Enoal"');
    expect(page).toMatch(
      /<input type="checkbox" name="logout" value="on" checked=""\/>Déconnecter les autres appareils/,
    );
    expect(page).toMatch(
      /<a class="settings-link" href="\/settings" aria-current="page">.*<span class="settings-label">Paramètres<\/span><\/a>/s,
    );
  });

  it("links to the page from the top bar", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    expect(await (await h.get("/records", cookie)).text()).toMatch(
      /<a class="settings-link" href="\/settings">/,
    );
  });

  it("changes the username once the current password is given", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    h.lines.length = 0;
    const response = await rename(h, cookie, PASSWORD, "  Lifter ");
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/settings?saved=username");
    expect(h.lines).toEqual([event("account_username_changed")]);
    expect(
      await (await h.get("/settings?saved=username", cookie)).text(),
    ).toContain("Nom d&#39;utilisateur enregistré.");
    const next = await h.form("/login", {
      username: "lifter",
      password: PASSWORD,
    });
    expect(next.status).toBe(303);
    // The other session is kept: the name is no secret.
    expect((await h.get("/", cookie)).status).toBe(200);
  });

  it("refuses an empty username without spending a try", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    h.lines.length = 0;
    const response = await rename(h, cookie, WRONG, "  ");
    expect(response.status).toBe(400);
    expect(await response.text()).toContain(
      "Le nom d&#39;utilisateur est obligatoire.",
    );
    expect(h.lines).toEqual([]);
  });

  it("sends the theme switch of a refused form back to the settings page", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    const response = await h.form(
      "/settings/username",
      { username: "", current: WRONG },
      { cookie, referer: `${ORIGIN}/settings` },
    );
    expect(await response.text()).toContain(
      '<input type="hidden" name="back" value="/settings"/>',
    );
  });

  it("groups the cards, the most used first and the danger zone last", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    const page = await (await h.get("/settings", cookie)).text();
    const order = [
      '<h2 class="group-title">Entraînement</h2>',
      'id="bodyweight-card"',
      '<h2 class="group-title">Affichage</h2>',
      'id="theme-card"',
      'id="language-card"',
      '<h2 class="group-title">Compte</h2>',
      'id="username-card"',
      'id="password-card"',
      'id="devices-card"',
      '<h2 class="group-title">Sauvegarde et export</h2>',
      'id="export-card"',
      'id="erase-card"',
    ].map((part) => page.indexOf(part));
    expect(order.every((at) => at >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it("opens the line of a refused form and leaves the other folded", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    const page = await (await rename(h, cookie, WRONG)).text();
    expect(page).toMatch(
      /<div class="account-row" id="username-card"><details open="">.*<\/summary><p class="error" role="alert"/,
    );
    expect(page).toContain(
      '<div class="account-row" id="password-card"><details><summary>',
    );
  });

  it("shows a saved message under its folded line", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    const page = await (await h.get("/settings?saved=password", cookie)).text();
    expect(page).toMatch(
      /<div class="account-row" id="password-card"><details><summary>.*<\/details><p class="notice" role="status">Mot de passe enregistré\.<\/p><\/div>/,
    );
  });

  it("counts wrong passwords across both forms and ends the session at the 5th", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    const other = await login(h);
    h.lines.length = 0;

    const first = await rename(h, cookie, WRONG);
    expect(first.status).toBe(403);
    const page = await first.text();
    expect(page).toContain("Mot de passe incorrect. Il reste 4 essais.");
    expect(page).toContain('value="Lifter"');
    expect(page).toMatch(/id="username-current"[^>]*aria-invalid="true"/);
    const second = await (await changePassword(h, cookie, WRONG, {})).text();
    expect(second).toContain("Il reste 3 essais.");
    // The box the visitor unticked stays unticked.
    expect(second).toMatch(/name="logout" value="on"\/>/);
    await rename(h, cookie, WRONG);
    expect(await (await rename(h, cookie, WRONG)).text()).toContain(
      "Il reste 1 essai.",
    );

    const last = await rename(h, cookie, WRONG);
    expect(last.status).toBe(403);
    expect(await last.text()).toContain(
      "Trop de mots de passe incorrects : cette session est fermée.",
    );
    expect(last.headers.get("set-cookie")).toMatch(/^liftrank_session=;/);
    expect(h.lines.slice(-2)).toEqual([
      event("account_password_invalid"),
      event("account_session_ended"),
    ]);
    expect((await h.get("/settings", cookie)).headers.get("location")).toBe(
      "/login",
    );
    // Nothing changed, the other session stays and the login is not slowed down.
    expect(h.db.select().from(user).get()?.username).toBe("Enoal");
    expect((await h.get("/settings", other)).status).toBe(200);
    expect(
      (await h.form("/login", { username: "Enoal", password: PASSWORD }))
        .status,
    ).toBe(303);
  });

  it("checks no more than five passwords when they arrive together", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    h.lines.length = 0;
    await Promise.all(
      Array.from({ length: 8 }, async () => rename(h, cookie, WRONG)),
    );
    const count = (name: string) =>
      h.lines.filter((line) => line.includes(` ${name} `)).length;
    expect(count("account_password_invalid")).toBe(5);
    expect(count("account_session_ended")).toBe(1);
    expect((await h.get("/settings", cookie)).headers.get("location")).toBe(
      "/login",
    );
  });

  it("forgets the wrong tries after a right password", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    for (let i = 0; i < 4; i++) await rename(h, cookie, WRONG);
    expect((await rename(h, cookie, PASSWORD)).status).toBe(303);
    expect(await (await rename(h, cookie, WRONG)).text()).toContain(
      "Il reste 4 essais.",
    );
  });

  it("refuses a short new password without spending a try", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    h.lines.length = 0;
    const response = await h.form(
      "/settings/password",
      { current: WRONG, password: "too short", confirm: "too short" }, // betterleaks:allow
      { cookie },
    );
    expect(response.status).toBe(400);
    expect(await response.text()).toContain("au moins 15 caractères");
    expect(h.lines).toEqual([]);
  });

  it("changes the password and ends the other sessions when ticked", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    const other = await login(h);
    h.lines.length = 0;

    const response = await changePassword(h, cookie, PASSWORD);
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(
      "/settings?saved=password-others",
    );
    expect(h.lines).toEqual([event("account_password_changed")]);
    const fresh = cookieOf(response);
    expect(fresh).not.toBe(cookie);
    expect(
      await (await h.get("/settings?saved=password-others", fresh)).text(),
    ).toContain(
      "Mot de passe enregistré. Les autres appareils sont déconnectés.",
    );
    expect((await h.get("/", cookie)).headers.get("location")).toBe("/login");
    expect((await h.get("/", other)).headers.get("location")).toBe("/login");
    expect(h.db.select().from(session).all()).toHaveLength(1);
    expect(
      (await h.form("/login", { username: "Enoal", password: PASSWORD }))
        .status,
    ).toBe(401);
    expect(
      (await h.form("/login", { username: "Enoal", password: NEW_PASSWORD }))
        .status,
    ).toBe(303);
  });

  it("keeps the other sessions when unticked", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    const other = await login(h);
    const response = await changePassword(h, cookie, PASSWORD, {});
    expect(response.headers.get("location")).toBe("/settings?saved=password");
    expect(response.headers.get("set-cookie")).toBeNull();
    expect((await h.get("/", cookie)).status).toBe(200);
    expect((await h.get("/", other)).status).toBe(200);
    expect(
      await (await h.get("/settings?saved=password", cookie)).text(),
    ).toContain("Mot de passe enregistré.");
  });
});

describe("erasing data from the settings", () => {
  const WRONG = "not the password"; // betterleaks:allow
  const event = (name: string) =>
    `2026-11-04T10:00:00.000Z ${name} remote=192.0.2.7 forwarded="-"`;
  const erase = (h: Harness, cookie: string, fields: Record<string, string>) =>
    h.form("/settings/erase", fields, { cookie });

  /** An account with the example data, a muscle taken out and a typed weight. */
  async function withData() {
    const h = setup();
    const cookie = await loggedIn(h);
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    importSets(h.db, readHevyExportFile(`${EXAMPLES_DIR}/hevy-workouts.csv`));
    h.db
      .insert(rankingMarks)
      .values({ kind: "muscle", name: "Chest", counted: false })
      .run();
    h.db
      .insert(bodyweights)
      .values({ date: "2025-01-01", bodyweight: 70 })
      .run();
    return { h, cookie };
  }
  const count = (h: Harness, table: SQLiteTable) =>
    h.db.select().from(table).all().length;

  it("shows the four choices, none ticked, last on the page", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    const page = await (await h.get("/settings", cookie)).text();
    expect(page).toContain(
      '<section id="erase-card" class="form-card danger-card group-wide">',
    );
    expect(page).toContain('action="/settings/erase#erase-card"');
    for (const choice of ["workouts", "bodyweights", "data", "everything"]) {
      expect(page).toContain(
        `<input type="radio" name="choice" value="${choice}" required=""/>`,
      );
    }
    expect(page).not.toMatch(/name="choice"[^>]*checked/);
    expect(page).toContain(
      '<button type="submit" class="danger">Effacer</button>',
    );
  });

  it("needs a login", async () => {
    const { h } = await withData();
    const response = await erase(h, "", {
      choice: "everything",
      current: PASSWORD,
    });
    expect(response.headers.get("location")).toBe("/login");
    expect(count(h, user)).toBe(1);
    expect(count(h, sets)).toBeGreaterThan(0);
  });

  it("refuses a missing choice before the password, so it costs no try", async () => {
    const { h, cookie } = await withData();
    h.lines.length = 0;
    const response = await erase(h, cookie, { current: WRONG });
    expect(response.status).toBe(400);
    expect(await response.text()).toContain(
      "Choisissez ce qu&#39;il faut effacer.",
    );
    expect(h.lines).toEqual([]);
    expect(count(h, sets)).toBeGreaterThan(0);
  });

  it("refuses a wrong password with the tries left, erasing nothing", async () => {
    const { h, cookie } = await withData();
    h.lines.length = 0;
    const response = await erase(h, cookie, {
      choice: "workouts",
      current: WRONG,
    });
    expect(response.status).toBe(403);
    const page = await response.text();
    expect(page).toContain("Il reste 4 essais.");
    // The choice stays ticked, so only the password is typed again.
    expect(page).toContain(
      '<input type="radio" name="choice" value="workouts" checked="" required=""/>',
    );
    expect(h.lines).toEqual([event("account_password_invalid")]);
    expect(count(h, sets)).toBeGreaterThan(0);
  });

  it.each([
    [
      "workouts",
      "Séances effacées.",
      [sets, rankingMarks],
      [bodyweights, exercises, user],
    ],
    [
      "bodyweights",
      "Séances et poids de corps effacés.",
      [sets, rankingMarks, bodyweights],
      [exercises, user],
    ],
    [
      "data",
      "Toutes les données sont effacées. Le compte reste.",
      [sets, rankingMarks, bodyweights, exercises, rankScale],
      [user],
    ],
  ] as const)(
    "%s erases its part, keeps the login and says so",
    async (choice, message, gone, kept) => {
      const { h, cookie } = await withData();
      h.lines.length = 0;
      const response = await erase(h, cookie, { choice, current: PASSWORD });
      expect(response.status).toBe(303);
      const location = response.headers.get("location") ?? "";
      expect(location).toBe(`/settings?saved=erased-${choice}`);
      expect(h.lines).toEqual([event(`data_erased choice=${choice}`)]);
      for (const table of gone) expect(count(h, table)).toBe(0);
      for (const table of kept) expect(count(h, table)).toBeGreaterThan(0);
      expect(await (await h.get(location, cookie)).text()).toContain(message);
    },
  );

  it("erases everything, logs a new setup code and opens the first visit", async () => {
    const { h, cookie } = await withData();
    const other = cookieOf(
      await h.form("/login", { username: "Enoal", password: PASSWORD }),
    );
    h.lines.length = 0;
    const response = await erase(h, cookie, {
      choice: "everything",
      current: PASSWORD,
    });
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/setup");
    expect(response.headers.get("set-cookie")).toContain(`${SESSION_COOKIE}=;`);
    for (const table of [sets, bodyweights, exercises, user, session]) {
      expect(count(h, table)).toBe(0);
    }
    expect(h.lines[0]).toBe(event("account_erased"));
    const logged =
      /^2026-11-04T10:00:00\.000Z setup_code ([A-Z0-9-]{14}) \(valid until the server restarts, enter it on \/setup\)$/.exec(
        h.lines[1] ?? "",
      );
    const code = logged?.[1] ?? "";
    expect(code).not.toBe(CODE);
    expect(h.lines).toHaveLength(2);
    // Neither login survives, and only the new code opens the account form.
    expect((await h.get("/", other)).headers.get("location")).toBe("/setup");
    expect((await h.form("/setup", { code: CODE })).status).toBe(403);
    expect((await h.form("/setup", { code })).status).toBe(200);
  });
});

describe("backing up and restoring from the settings", () => {
  const WRONG = "not the password"; // betterleaks:allow
  const event = (name: string) =>
    `2026-11-04T10:00:00.000Z ${name} remote=192.0.2.7 forwarded="-"`;
  const BIG = 1024 * 1024;

  /** A signed-in account whose database holds a row in every table. */
  async function withData(importMaxBytes = BIG) {
    const h = setup({ importMaxBytes });
    // The examples' own account makes way for one this harness can sign in to.
    fillEveryTable(h.db);
    h.db.delete(session).run();
    h.db.delete(user).run();
    const cookie = await loggedIn(h);
    return { h, cookie };
  }
  const count = (h: Harness, table: SQLiteTable) =>
    h.db.select().from(table).all().length;
  const restore = (
    h: Harness,
    cookie: string,
    files: readonly File[],
    current: string,
  ) => h.upload("/settings/restore", "file", files, { cookie }, { current });
  const backupOf = async (h: Harness, cookie: string) =>
    new File(
      [await (await h.get("/settings/backup", cookie)).arrayBuffer()],
      "liftrank-2026-11-04.db",
    );

  it("shows the card between the export and the danger zone", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    const page = await (await h.get("/settings", cookie)).text();
    const at = (text: string) => page.indexOf(text);
    expect(at('id="export-card"')).toBeLessThan(at('id="backup-card"'));
    expect(at('id="backup-card"')).toBeLessThan(at('id="erase-card"'));
    expect(page).toContain(
      '<a class="button quiet backup-download" href="/settings/backup" download="">Télécharger une sauvegarde</a>',
    );
    expect(page).toContain(
      'action="/settings/restore#backup-card" enctype="multipart/form-data"',
    );
    // The restore sits in a red block, since it erases the current data.
    expect(page).toContain(
      `<div class="restore-zone"><h4>Restaurer une sauvegarde</h4><p class="restore-warning">${html("Vos données actuelles seront effacées. Téléchargez d'abord une sauvegarde.")}</p>`,
    );
  });

  it("needs a login for both", async () => {
    const h = setup();
    await loggedIn(h);
    expect((await h.get("/settings/backup")).headers.get("location")).toBe(
      "/login",
    );
    const response = await h.upload("/settings/restore", "file", [
      new File(["x"], "a.db"),
    ]);
    expect(response.headers.get("location")).toBe("/login");
  });

  it("downloads a copy named by the day, without the account", async () => {
    const { h, cookie } = await withData();
    h.lines.length = 0;
    const response = await h.get("/settings/backup", cookie);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe(
      "application/vnd.sqlite3",
    );
    expect(response.headers.get("content-disposition")).toBe(
      'attachment; filename="liftrank-2026-11-04.db"',
    );
    expect(response.headers.get("cache-control")).toBe("no-store");
    const file = Buffer.from(await response.arrayBuffer());
    expect(file.toString("latin1", 68, 72)).toBe("LFRK");
    expect(file.includes("scrypt")).toBe(false);
    expect(h.lines).toEqual([event("backup_downloaded")]);
  });

  it("restores the copy and keeps the account of this instance", async () => {
    const { h, cookie } = await withData();
    const file = await backupOf(h, cookie);
    const again = setup({ importMaxBytes: BIG });
    const other = await loggedIn(again);
    const users = again.db.select().from(user).all();
    again.lines.length = 0;
    const response = await restore(again, other, [file], PASSWORD);
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/settings?saved=restored");
    expect(again.lines).toEqual([event("data_restored")]);
    expect(count(again, sets)).toBe(count(h, sets));
    expect(count(again, rankingMarks)).toBe(count(h, rankingMarks));
    expect(count(again, bodyweights)).toBe(count(h, bodyweights));
    expect(again.db.select().from(user).all()).toEqual(users);
    expect((await again.get("/", other)).status).toBe(200);
    expect(
      await (await again.get("/settings?saved=restored", other)).text(),
    ).toContain("Sauvegarde restaurée.");
  });

  it("refuses a missing file before the password, so it costs no try", async () => {
    const { h, cookie } = await withData();
    h.lines.length = 0;
    const response = await h.upload(
      "/settings/restore",
      "file",
      [],
      { cookie },
      { current: WRONG },
    );
    expect(response.status).toBe(400);
    expect(await response.text()).toContain(
      "Choisissez un fichier de sauvegarde.",
    );
    expect(h.lines).toEqual([]);
  });

  it("refuses a wrong password with the tries left, changing nothing", async () => {
    const { h, cookie } = await withData();
    const before = count(h, sets);
    const empty = setup();
    const file = await backupOf(empty, await loggedIn(empty));
    h.lines.length = 0;
    const response = await restore(h, cookie, [file], WRONG);
    expect(response.status).toBe(403);
    expect(await response.text()).toContain("Il reste 4 essais.");
    expect(h.lines).toEqual([event("account_password_invalid")]);
    expect(count(h, sets)).toBe(before);
  });

  it("refuses a file that is not a backup, changing nothing", async () => {
    const { h, cookie } = await withData();
    const before = count(h, sets);
    const response = await restore(
      h,
      cookie,
      [new File(["date,exercise\n"], "workouts.csv")],
      PASSWORD,
    );
    expect(response.status).toBe(400);
    expect(await response.text()).toContain(
      html("Ce fichier n'est pas une sauvegarde Liftrank."),
    );
    expect(count(h, sets)).toBe(before);
  });

  it("refuses a file over the size limit", async () => {
    const { h, cookie } = await withData(64 * 1024);
    const file = await backupOf(h, cookie);
    expect(file.size).toBeGreaterThan(64 * 1024);
    const response = await restore(h, cookie, [file], PASSWORD);
    expect(response.status).toBe(400);
    expect(await response.text()).toContain(
      "Fichier trop gros : 0 Mo au plus.",
    );
  });
});

describe("the ranking on the home page", () => {
  const seed = (
    h: Harness,
    uncertainPushUp = false,
    emblems?: ReferenceData["emblems"],
  ) => {
    const base = readReferenceFiles(EXAMPLES_DIR);
    const loaded = emblems === undefined ? base : { ...base, emblems };
    const reference = uncertainPushUp
      ? {
          ...loaded,
          exercises: new Map(
            [...loaded.exercises].map(([name, exercise]) => [
              name,
              name === "Push-up"
                ? { ...exercise, standard: "", mapping: "to_confirm" as const }
                : exercise,
            ]),
          ),
        }
      : loaded;
    saveReferenceData(h.db, reference);
    importSets(h.db, readHevyExportFile(`${EXAMPLES_DIR}/hevy-workouts.csv`));
  };

  it("shows the overall rank, the muscles and their exercises, in French", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const page = await (await h.get("/", cookie)).text();
    expect(page).toContain("Au 04/03/2026 · 28 derniers jours");
    expect(page).toContain('<p class="rank-name">Gold 1</p>');
    expect(page).toContain("<strong>55</strong><span> / 100 Points</span>");
    expect(page).toContain("<strong>45 Points</strong> avant Gold 2");
    for (const muscle of ["Abs", "Biceps", "Chest"]) {
      expect(page).toContain(`<h3>${muscle}</h3>`);
    }
    // Exercises sit inside the card of their muscle, closed until opened on a phone.
    expect(page).toMatch(/<details class="card" style="--rank:#[0-9a-f]{6}">/);
    expect(page).not.toContain("<details open");
    // The best value sits under the exercise name, the rank and points on the right.
    const points = (n: number) =>
      `<b>${String(n)}<span class="visually-hidden"> Points</span></b>`;
    expect(page).toMatch(
      new RegExp(
        `<span>Bench press</span><small>80 kg</small></span><span class="ex-rank"><svg.*?</svg><span>Gold 1</span>${points(58)}`,
      ),
    );
    expect(page).toMatch(
      new RegExp(
        `<span>Push-up</span><small>18 rép\\.</small></span><span class="ex-rank"><svg.*?</svg><span>Bronze 2</span>${points(94)}`,
      ),
    );
    expect(page).toMatch(
      new RegExp(
        `<span>Plank</span><small>1 min 15 s</small></span><span class="ex-rank"><svg.*?</svg><span>Silver 2</span>${points(18)}`,
      ),
    );
    expect(page).toContain("55,7 kg");
  });

  it("keeps the page title for screen readers only", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const page = await (await h.get("/", cookie)).text();
    expect(page).toContain('<h1 class="visually-hidden">Classement</h1>');
  });

  it("offers a search over every exercise of the page, hidden until its script runs", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const page = await (await h.get("/", cookie)).text();
    const search =
      /<div class="ex-search".*?<\/ul><\/div>/.exec(page)?.[0] ?? "";
    expect(search).toMatch(/^<div class="ex-search" role="search" hidden/);
    expect(search).toContain(
      '<label for="ex-search" class="visually-hidden">Chercher un exercice',
    );
    expect(search).toContain('placeholder="Chercher un exercice…"');
    // The cross that empties the field waits, hidden, for something typed.
    expect(search).toMatch(
      /<button type="button" class="ex-search-clear" aria-label="Effacer la recherche" hidden="">/,
    );
    expect(search).toContain('data-none="Aucun exercice trouvé"');
    expect(page).toContain('<script type="module" src="/static/search.js">');
    // Each exercise linked elsewhere on the page has one line, drawn as in its card.
    const links = (html: string) =>
      [...html.matchAll(/href="(\/exercise\/[^"]+)"/g)].map((m) => m[1]);
    const inSearch = links(search);
    const elsewhere = new Set(links(page.replace(search, "")));
    expect(inSearch.length).toBeGreaterThan(0);
    expect(new Set(inSearch).size).toBe(inSearch.length);
    expect(new Set(inSearch)).toEqual(elsewhere);
    expect(search).toMatch(
      /<span>Bench press<\/span><small>80 kg<\/small><\/span><span class="ex-rank"><svg.*?<\/svg><span>Gold 1<\/span>/,
    );
    const script = await h.get("/static/search.js", cookie);
    expect(script.status).toBe(200);
  });

  it("colours the overall card, names the strongest and weakest muscles, and folds every rank", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const page = await (await h.get("/", cookie)).text();
    const hero =
      /<section class="hero ranked".*?<\/section>/.exec(page)?.[0] ?? "";
    expect(hero).toMatch(
      /^<section class="hero ranked" style="--rank:#[0-9a-f]{6};--glow-l:\d+;--glow-d:\d+"><div class="band" aria-hidden="true"><\/div>/,
    );
    expect(hero).not.toContain("Précédent");
    expect(hero).toMatch(
      /<small>Point fort<\/small>Biceps<em>Diamond 1 · 96 pts<\/em>/,
    );
    expect(hero).toMatch(
      /<small>À travailler<\/small>Chest<em>Silver 2 · 11 pts<\/em>/,
    );
    const ranks =
      /<details class="all-ranks">.*?<\/details>/.exec(page)?.[0] ?? "";
    expect(ranks).toContain(
      '<summary>Voir les 25 rangs<span class="count">10 / 25 débloqués</span></summary>',
    );
    expect(ranks.match(/<li class="done">/g)).toHaveLength(9);
    expect(ranks).toContain('<li class="current"><span class="you">Toi</span>');
    // Ranks ahead show their own plate, faded by CSS, never a padlock.
    expect(ranks.match(/<li class="ahead"><svg class="plate"/g)).toHaveLength(
      15,
    );
    expect(ranks).not.toContain("plate locked");
    // Each muscle card carries its rank colour for the band.
    expect(page).toMatch(
      /<details class="card" style="--rank:#[0-9a-f]{6}"><summary>/,
    );
  });

  it("fills the gauges and says so at the top rank, which has no points", async () => {
    const h = setup();
    seed(h);
    const data = loadRankingData(h.db);
    const ladder = rankLadder(data.scale);
    const top = ladder.at(-1) ?? "";
    const snapshot = rankAt(data, latestSetDate(data));
    const rows = snapshot.rows.map((r) =>
      r.kind === "overall" || (r.kind === "muscle" && r.muscle === "Abs")
        ? { ...r, rank: top, points: 0 }
        : r,
    );
    const page = String(
      await HomePage({
        ranking: {
          state: "ready",
          snapshot: { ...snapshot, rows },
          retired: { muscles: [], exercises: [] },
          marks: NO_MARKS,
          outOfWindow: [],
          emblems: loadRankEmblems(h.db),
          ladder,
        },
      }),
    );
    const hero =
      /<section class="hero ranked".*?<\/section>/.exec(page)?.[0] ?? "";
    expect(hero).toContain(
      '<p class="score"><strong>Rang maximal</strong></p>',
    );
    expect(hero).toContain('aria-label="Rang maximal"');
    expect(hero.match(/--fill:100%/g)).toHaveLength(10);
    expect(hero).not.toContain("Prochain");
    expect(hero).not.toContain("avant");
    expect(page).toContain("25 / 25 débloqués");
    const abs =
      /<details class="card"[^>]*><summary>.*?<h3>Abs<\/h3>.*?<\/summary>/.exec(
        page,
      )?.[0] ?? "";
    expect(abs).toContain('<p class="card-pts">Rang maximal</p>');
    // A full ring: the dash covers the whole circle.
    expect(abs).toMatch(/stroke-dasharray="(\S+) \1"/);
  });

  // The `<li>` of one exercise, with its emblem.
  const lineOf = (page: string, exercise: string) =>
    new RegExp(
      `<li><a class="ex-link"[^>]*><span class="ex"><span>${exercise}<.*?</li>`,
    ).exec(page)?.[0] ?? "";
  const dotsIn = (line: string) => (line.match(/class="dot"/g) ?? []).length;

  it("draws each rank as a disc in its colour with one dot per division", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const page = await (await h.get("/", cookie)).text();
    const bench = lineOf(page, "Bench press");
    expect(bench).toContain('fill="#d4a017"');
    expect(dotsIn(bench)).toBe(1);
    // Dark dots on a light disc, white on a dark one.
    expect(bench).toContain('fill="#1b1d20"');
    const push = lineOf(page, "Push-up");
    expect(push).toContain('fill="#a8693a"');
    expect(dotsIn(push)).toBe(2);
    expect(push).toContain('fill="#ffffff"');
    // The overall rank has the large disc.
    expect(page).toContain(
      '<div class="hero-plate"><svg class="plate big" width="168"',
    );
  });

  it("uses the dots of the scale file instead of the number in the name", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(
      h,
      false,
      new Map([["Gold 1", { color: "#f5c400", dots: 8, family: null }]]),
    );
    const page = await (await h.get("/", cookie)).text();
    expect(dotsIn(lineOf(page, "Bench press"))).toBe(8);
    expect(lineOf(page, "Bench press")).toContain('fill="#f5c400"');
  });

  it("draws a grey disc when the scale file declares no emblem", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h, false, new Map());
    const page = await (await h.get("/", cookie)).text();
    const bench = lineOf(page, "Bench press");
    expect(bench).toContain('fill="#8a9099"');
    // The dots still come from the number in the name.
    expect(dotsIn(bench)).toBe(1);
  });

  it("lists the unknown exercise names to map", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const page = await (await h.get("/", cookie)).text();
    expect(page).toContain("Exercices inconnus (1)");
    expect(page).toContain("Lat Pulldown (Cable)");
    expect(page).toContain(
      '<a href="/data/exercise-names">Noms d&#39;exercices</a>',
    );
    expect(page).toContain(
      'href="/data/exercise-names/new?source=hevy&amp;name=Lat%20Pulldown%20(Cable)">Associer</a>',
    );
    expect(page).not.toContain("Non classés");
  });

  it("keeps the exercises to check apart, after the muscles", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h, true);
    const page = await (await h.get("/", cookie)).text();
    const review = page.indexOf(
      '<section class="review"><div class="section-head"><h2>À vérifier</h2>',
    );
    expect(review).toBeGreaterThan(page.indexOf('<div class="cards">'));
    expect(page.indexOf("Non classés (1)")).toBeGreaterThan(review);
    expect(page.indexOf("Exercices inconnus (1)")).toBeGreaterThan(review);
  });

  it("lists the exercises it could not rank, with the reason", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h, true);
    const page = await (await h.get("/", cookie)).text();
    expect(page).toContain("Non classés (1)");
    expect(page).toContain("correspondance avec le standard : à confirmer");
  });

  it("links the exercises with no set in the window, greyed out", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const header = readFileSync(
      `${EXAMPLES_DIR}/hevy-workouts.csv`,
      "utf8",
    ).split("\n")[0];
    // A late bench session moves the window past every other exercise.
    importSets(
      h.db,
      parseHevyExport(
        "later.csv",
        `${header ?? ""}\n"Push day","9 avr. 2026, 18:00","9 avr. 2026, 19:00","","Bench Press (Barbell)","","",0,"normal",70,8,"","",8\n`,
      ),
    );
    const page = await (await h.get("/", cookie)).text();
    // Chest still has a card: Push-up sits at its bottom, with no rank or bar.
    const chest = /<h3>Chest<\/h3>.*?<\/details>/s.exec(page)?.[0] ?? "";
    expect(chest).toContain(
      `<li class="paused"><a class="ex-link" href="/exercise/Push-up"><span class="ex"><span>Push-up</span><small>Aucune série depuis 28 jours · dernière le 2 mars</small></span><span class="ex-rank">${lock(22)}<span>Non classé</span></span></a></li>`,
    );
    expect(chest.indexOf("Push-up")).toBeGreaterThan(
      chest.indexOf("Bench press"),
    );
    // Abs and Biceps have no card left: their exercises go to the unranked list.
    expect(page).not.toContain("<h3>Abs</h3>");
    expect(page).toContain("Non classés (2)");
    expect(page).toContain(
      '<a href="/exercise/Plank">Plank</a> (Abs) : aucune série depuis 28 jours (dernière le 4 mars)',
    );
    expect(page).toContain(
      '<a href="/exercise/Barbell%20curl">Barbell curl</a>',
    );
  });

  it("lists an exercise that cannot rank with its reason, not in its card", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    // Push-up has no confirmed standard, so a new set would not rank it either.
    seed(h, true);
    const header = readFileSync(
      `${EXAMPLES_DIR}/hevy-workouts.csv`,
      "utf8",
    ).split("\n")[0];
    importSets(
      h.db,
      parseHevyExport(
        "later.csv",
        `${header ?? ""}\n"Push day","9 avr. 2026, 18:00","9 avr. 2026, 19:00","","Bench Press (Barbell)","","",0,"normal",70,8,"","",8\n`,
      ),
    );
    const page = await (await h.get("/", cookie)).text();
    const chest = /<h3>Chest<\/h3>.*?<\/details>/s.exec(page)?.[0] ?? "";
    expect(chest).not.toContain("Push-up");
    expect(page).toContain(
      '<a href="/exercise/Push-up">Push-up</a> (Chest) : correspondance avec le standard : à confirmer',
    );
    expect(page).toContain("Non classés (3)");
  });

  it("says what is missing when the reference data is not loaded", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    const response = await h.get("/", cookie);
    expect(response.status).toBe(200);
    const page = await response.text();
    expect(page).toContain("ne sont pas encore chargées");
    expect(page).toContain(
      '<a class="button" href="/data">Charger les données de référence</a>',
    );
    expect(page).not.toContain("pnpm");
  });

  it("says what is missing when no set was imported", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    const page = await (await h.get("/", cookie)).text();
    expect(page).toContain("Aucune séance importée");
    expect(page).toContain(
      '<a class="button" href="/data">Importer des séances</a>',
    );
    expect(page).not.toContain("pnpm");
  });

  it("stays behind the login", async () => {
    const h = setup();
    await createAccount(h);
    seed(h);
    const response = await h.get("/");
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/login");
  });
});

describe("the ranks over time page", () => {
  const seed = (h: Harness) => {
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    importSets(h.db, readHevyExportFile(`${EXAMPLES_DIR}/hevy-workouts.csv`));
  };

  it("draws the overall chart, then one chart per muscle, in French", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const response = await h.get("/history", cookie);
    expect(response.status).toBe(200);
    const page = await response.text();
    expect(page).toContain("Évolution des rangs");
    // The overall chart comes in four sizes. In the example, Abs and Biceps have one
    // session each, so only Chest has a chart, in two sizes. The four others draw what
    // comes next, under "Ahead". "Compare" draws four sizes of each of its
    // views: every muscle, then each of the three muscles.
    expect(page.match(/<svg class="chart (?!compare-chart)/g)).toHaveLength(10);
    expect(page.match(/<svg class="chart compare-chart /g)).toHaveLength(16);
    expect(page.match(/data-chart="future-data"/g)).toHaveLength(4);
    for (const [name, box] of [
      ["only-narrow", "360 210"],
      ["only-medium", "540 240"],
      ["only-large", "740 260"],
      ["only-wide", "1000 280"],
    ]) {
      expect(page).toContain(
        `<svg class="chart ${String(name)}" viewBox="0 0 ${String(box)}"`,
      );
    }
    expect(page).toContain(
      '<svg class="chart fit-column" viewBox="0 0 360 200"',
    );
    expect(page).toContain('<svg class="chart fit-row" viewBox="0 0 540 260"');
    expect(page.match(/<p class="single">/g)).toHaveLength(2);
    for (const muscle of ["Abs", "Biceps", "Chest"]) {
      expect(page).toContain(`<h3>${muscle}</h3>`);
    }
    // Two session dates for the overall rank, ending at Gold 1.
    expect(page).toMatch(
      /aria-label="Global : .* - \d+ Points, puis Gold 1 - 55 Points après 2 séances\."/,
    );
    // Rank names on the vertical axis, the first and last dates below.
    expect(page).toContain("Gold 1</text>");
    expect(page).toContain("02/03/2026");
    expect(page).toContain("04/03/2026");
  });

  it("switches between the history and what comes next, the history first", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const page = await (await h.get("/history", cookie)).text();
    expect(page).toContain(
      '<a href="/history" aria-current="true" data-pane="history"><span>Historique</span></a><a href="/history?view=compare" data-pane="compare"><span>Comparer</span></a><a href="/history?view=future" data-pane="future"><span>À venir</span></a>',
    );
    expect(page).toContain('<div class="chart-pane" data-pane="history">');
    expect(page).toContain(
      '<div class="chart-pane" data-pane="future" hidden="">',
    );
    // The last session is on 4 March: every set has left the window 28 days later.
    expect(page).toContain(
      '<span class="future-when">à partir du 1 avr.</span>',
    );
    const future = await (await h.get("/history?view=future", cookie)).text();
    expect(future).toContain(
      '<div class="chart-pane" data-pane="history" hidden="">',
    );
    expect(future).toContain('<div class="chart-pane" data-pane="future">');
    // A session still to come has no page to open.
    const data =
      /<script type="application\/json" id="future-data">(.*?)<\/script>/.exec(
        future,
      )?.[1];
    expect(data).toContain(
      '"links":["/sessions/2026-03-02","/sessions/2026-03-04",null]',
    );
  });

  it("compares every muscle on one chart, then one muscle and its exercises", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const page = await (await h.get("/history?view=compare", cookie)).text();
    expect(page).toContain('<div class="chart-pane" data-pane="compare">');
    expect(page).toContain(
      '<a href="/history?view=compare" data-group="0" aria-current="true">Muscles</a><a href="/history?view=compare&amp;muscle=Abs" data-group="1">Abs</a>',
    );
    // "Muscles" shows first; each muscle's view waits, hidden.
    expect(page).toContain('<div class="compare-group" data-group="0">');
    expect(page).toContain(
      '<div class="compare-group" data-group="3" hidden="">',
    );
    expect(page).toContain('aria-label="Tous les muscles et le rang global"');
    // The muscles take the colours in order; the overall line is the thick one.
    expect(page).toContain('<path class="compare-line" d="M78 ');
    expect(page).toMatch(
      /<path class="compare-line" d="[^"]*" style="--series:var\(--series-1\)" data-line="0"/,
    );
    expect(page).toMatch(
      /<path class="compare-line strong" d="[^"]*" data-line="3"/,
    );
    expect(page).toContain(
      '<li class="strong" data-line="3"><span class="compare-swatch strong"></span><span class="compare-name">Global</span><span class="compare-rank">Gold 1 · 55 pts</span></li>',
    );

    const chest = await (
      await h.get("/history?view=compare&muscle=Chest", cookie)
    ).text();
    expect(chest).toContain(
      '<a href="/history?view=compare&amp;muscle=Chest" data-group="3" aria-current="true">Chest</a>',
    );
    expect(chest).toContain('<div class="compare-group" data-group="3">');
    expect(chest).toContain(
      '<div class="compare-group" data-group="0" hidden="">',
    );
    expect(chest).toContain('aria-label="Chest et ses exercices"');
    expect(chest).toContain(
      "Toucher un exercice pour le voir sur la courbe, puis à nouveau pour ouvrir sa page",
    );

    const json =
      /<script type="application\/json" id="compare-data">(.*?)<\/script>/s.exec(
        chest,
      )?.[1];
    const data = JSON.parse(json ?? "null") as CompareData;
    expect(data.groups.map((g) => g.at(-1)?.name)).toEqual([
      "Global",
      "Abs",
      "Biceps",
      "Chest",
    ]);
    // A muscle line of "Muscles" opens that muscle's view, an exercise its page.
    expect(data.groups[0]?.[2]).toMatchObject({ name: "Chest", group: 3 });
    expect(data.groups[3]?.[0]?.href).toMatch(/^\/exercise\//);
    expect(data.groups[3]?.at(-1)).not.toHaveProperty("href");
    expect(data.dates).toEqual(["02/03/2026", "04/03/2026"]);

    // An unknown muscle falls back to "Muscles".
    const unknown = await (
      await h.get("/history?view=compare&muscle=Nope", cookie)
    ).text();
    expect(unknown).toContain('<div class="compare-group" data-group="0">');

    const english = await (
      await h.get("/history?view=compare", `${cookie}; liftrank_language=en`)
    ).text();
    expect(english).toContain("<span>Compare</span>");
    expect(english).toContain('aria-label="Every muscle and the overall rank"');
  });

  it("draws one dot per session and hands the sessions to the chart script", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const page = await (await h.get("/history", cookie)).text();
    // Two sessions: two dots in each of the four copies of the overall chart.
    const overall =
      /<svg class="chart only-narrow"[^>]*data-curve="0".*?<\/svg>/.exec(
        page,
      )?.[0];
    expect(overall).toMatch(
      /<path class="dots" d="M[\d.]+ [\d.]+h0\.01M[\d.]+ [\d.]+h0\.01"/,
    );
    expect(page).toContain(
      '<script type="module" src="/static/chart.js"></script>',
    );

    const json =
      /<script type="application\/json" id="chart-data">(.*?)<\/script>/s.exec(
        page,
      )?.[1];
    const data = JSON.parse(json ?? "null") as ChartData;
    expect(data.labels).toEqual(strings.history.tip);
    expect(data.dates).toEqual(["02/03/2026", "04/03/2026"]);
    expect(data.muscles).toEqual(["Abs", "Biceps", "Chest"]);
    // The overall curve first, ending at Gold 1 with 55 points.
    expect(data.curves[0]?.muscle).toBe(-1);
    const last = data.curves[0]?.points.at(-1);
    expect(last?.[0]).toBe(1);
    expect(data.ladder[last?.[1] ?? -1]).toBe("Gold 1");
    expect(last?.[2]).toBe(55);
    expect(data.colors[last?.[1] ?? -1]).toBe("#d4a017");
    // Each session opens its page; a muscle chart opens it on that muscle's line.
    expect(data.links).toEqual([
      "/sessions/2026-03-02",
      "/sessions/2026-03-04",
    ]);
    expect(data.curves[0]?.anchor).toBeUndefined();
    expect(data.curves.slice(1).map((c) => c.anchor)).toEqual([
      "muscle-abs",
      "muscle-biceps",
      "muscle-chest",
    ]);
    // Each session lists its exercises with their working sets.
    for (const session of data.sessions) {
      expect(session.length).toBeGreaterThan(0);
      for (const [exercise, sets] of session) {
        expect(data.exercises[exercise]?.[0]).not.toBe("");
        expect(sets).toBeGreaterThan(0);
      }
    }
  });

  it("keeps a name with markup inside the chart data", async () => {
    const h = setup();
    seed(h);
    const data = loadRankingData(h.db);
    const built = buildHistory(rankHistory(data), data.scale);
    if (built === null) throw new Error("no history");
    const date = built.overall[0]?.date ?? "";
    const page = String(
      await HistoryPage({
        view: {
          state: "ready",
          history: built,
          sessions: new Map([
            [date, [{ exercise: "</script><b>x", muscle: "", sets: 1 }]],
          ]),
          ...NO_TRENDS,
          emblems: loadRankEmblems(h.db),
        },
      }),
    );
    expect(page).not.toContain("</script><b>");
    expect(page).toContain("\\u003c/script>\\u003cb>x");
  });

  it("draws each muscle on the whole ranks it passes through", async () => {
    const h = setup();
    seed(h);
    const data = loadRankingData(h.db);
    const built = buildHistory(rankHistory(data), data.scale);
    if (built === null) throw new Error("no history");
    const { ladder } = built;
    // Two sessions per muscle, at these heights: a rank index plus points / 100.
    const at = (heights: readonly number[]) =>
      built.overall.map((p, i) => {
        const height = heights[i] ?? 0;
        const index = Math.floor(height);
        return {
          ...p,
          height,
          rank: ladder[index] ?? "",
          points: Math.round((height - index) * 100),
        };
      });
    const history = {
      ...built,
      muscles: [
        { muscle: "Abs", curve: at([5.2, 5.8]) },
        { muscle: "Biceps", curve: at([5.9, 6.3]) },
      ],
    };
    const page = String(
      await HistoryPage({
        view: {
          state: "ready",
          history,
          sessions: new Map(),
          ...NO_TRENDS,
          emblems: loadRankEmblems(h.db),
        },
      }),
    );
    const [one, two] = [
      ...page.matchAll(
        /<h3>.*?<\/h3>.*?(<svg class="chart fit-column".*?<\/svg>)/g,
      ),
    ].map((m) => m[1] ?? "");
    const ranks = (svg: string) =>
      [...svg.matchAll(/class="rank-label[^"]*"[^>]*>([^<]+)<\/text>/g)].map(
        (t) => t[1],
      );
    // One rank: its name inside the band, marks every 25 points on the axis.
    expect(ranks(one ?? "")).toEqual([ladder[5]]);
    expect(one).toMatch(/class="rank-label is-current" x="84"/);
    expect(one?.match(/<line class="mark"/g)).toHaveLength(3);
    expect(
      [...(one ?? "").matchAll(/class="value-label"[^>]*>([^<]+)</g)].map(
        (t) => t[1],
      ),
    ).toEqual(["25 pts", "50 pts", "75 pts"]);
    // Two ranks: both names on the axis, no marks, nothing above or below.
    expect(ranks(two ?? "")).toEqual([ladder[5], ladder[6]]);
    expect(two).not.toContain('class="mark"');
    expect(two).toMatch(/class="rank-label" x="70"/);
  });

  it("sums up the overall progress and tints each band with its rank colour", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const page = await (await h.get("/history", cookie)).text();
    expect(page).toMatch(
      /<p class="since">Depuis le 02\/03\/2026 <strong>\S+ \d → Gold 1<\/strong><\/p>/,
    );
    expect(page).toContain(
      '<p class="panel-rank">Gold 1 <span>55 / 100 Points</span></p>',
    );
    // The change since the previous session, counted across ranks, in the gain colour.
    expect(page).toContain(
      '<p class="since">Depuis la séance du 02/03/2026 <strong class="up">+244 Points</strong></p>',
    );
    // The end point is labelled with its rank and points, in its rank colour.
    expect(page).toContain(">Gold 1 · 55</text>");
    expect(page).toMatch(/class="end" [^>]*style="fill:#d4a017"/);
    // The band of the current rank stands out from the others.
    expect(page).toMatch(/<rect class="current" [^>]*style="--rank:#d4a017"/);
    expect(page).toMatch(/<rect class="band" [^>]*style="--rank:#a9b1ba"/);
    // Muscle cards fold on phones, closed at first.
    expect(page.match(/<details class="card chart-card">/g)).toHaveLength(3);
    expect(page).not.toContain("<details open");
  });

  it("explains a muscle with one session, and marks the top rank", async () => {
    const h = setup();
    seed(h);
    const data = loadRankingData(h.db);
    const built = buildHistory(rankHistory(data), data.scale);
    if (built === null) throw new Error("no history");
    const top = built.ladder.at(-1) ?? "";
    const [abs, ...others] = built.muscles;
    const once = abs?.curve.at(-1);
    if (abs === undefined || once === undefined) throw new Error("no muscle");
    const history = {
      ...built,
      overall: built.overall.map((p, i, all) =>
        i === all.length - 1 ? { ...p, rank: top, points: 0 } : p,
      ),
      muscles: [{ ...abs, curve: [once] }, ...others],
    };
    const page = String(
      await HistoryPage({
        view: {
          state: "ready",
          history,
          sessions: new Map(),
          ...NO_TRENDS,
          emblems: loadRankEmblems(h.db),
        },
      }),
    );
    const card = /<h3>Abs<\/h3>.*?<\/details>/.exec(page)?.[0] ?? "";
    expect(card).toContain(
      html(
        `Une seule séance pour l'instant, au ${frenchDate(once.date)}. La courbe apparaîtra après la prochaine.`,
      ),
    );
    expect(card).not.toContain("<svg");
    expect(page).toContain(
      `<p class="panel-rank">${top} <span>Rang maximal</span></p>`,
    );
    expect(page).toContain(`>${top}</text>`);
  });

  it("is linked from the top bar, which marks the current page", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    const home = await (await h.get("/", cookie)).text();
    // Each link holds a hidden icon, for the phone tab bar, then its name.
    const link = (attributes: string, label: string) =>
      new RegExp(
        `<a ${attributes}><svg [^>]*aria-hidden="true"><path [^>]*></path></svg><span>${label}</span></a>`,
      );
    expect(home).toMatch(link('href="/" aria-current="page"', "Classement"));
    expect(home).toMatch(link('href="/history"', "Évolution"));
    const history = await (await h.get("/history", cookie)).text();
    expect(history).toMatch(link('href="/"', "Classement"));
    expect(history).toMatch(
      link('href="/history" aria-current="page"', "Évolution"),
    );
    expect(history).toContain('action="/logout"');
    // A real button, named for screen readers even when phones show the icon alone.
    expect(history).toMatch(
      /<button type="submit" class="logout">.*<span class="logout-label">Se déconnecter<\/span><\/button>/s,
    );
  });

  it("says what is missing when there is nothing to draw", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    expect(await (await h.get("/history", cookie)).text()).toContain(
      "ne sont pas encore chargées",
    );
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    expect(await (await h.get("/history", cookie)).text()).toContain(
      "Aucune séance importée",
    );
  });

  it("stays behind the login", async () => {
    const h = setup();
    await createAccount(h);
    seed(h);
    const response = await h.get("/history");
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/login");
  });
});

describe("the exercise page", () => {
  // `rename` gives an exercise another catalog name, `uncertain` unranks Push-up.
  const seed = (
    h: Harness,
    options: { rename?: string; uncertain?: boolean } = {},
  ) => {
    const base = readReferenceFiles(EXAMPLES_DIR);
    const named = (name: string) =>
      name === "Bench press" ? (options.rename ?? name) : name;
    saveReferenceData(h.db, {
      ...base,
      exercises: new Map(
        [...base.exercises].map(([name, exercise]) => [
          named(name),
          {
            ...exercise,
            name: named(name),
            ...(options.uncertain === true && name === "Push-up"
              ? { standard: "", mapping: "to_confirm" as const }
              : {}),
          },
        ]),
      ),
      exerciseNames: base.exerciseNames.map((n) => ({
        ...n,
        exercise: named(n.exercise),
      })),
      loadRules: base.loadRules.map((r) => ({
        ...r,
        exercise: named(r.exercise),
      })),
    });
    importSets(h.db, readHevyExportFile(`${EXAMPLES_DIR}/hevy-workouts.csv`));
  };

  it("shows the current rank, the best performance, the chart and the sets", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const response = await h.get("/exercise/Bench%20press", cookie);
    expect(response.status).toBe(200);
    const page = await response.text();
    expect(page).toContain("<title>Bench press · Liftrank</title>");
    // The back arrow: the browser's Back through the script, the ranking without it.
    expect(page).toContain(
      '<div class="page-top"><a class="back" href="/" title="Retour" data-back=""><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6"></path></svg><span class="visually-hidden">Retour</span></a><p class="eyebrow">Chest</p></div><h1>Bench press</h1>',
    );
    expect(page).toContain(
      '<script type="module" src="/static/back.js"></script><script type="module" src="/static/swap.js"></script><script type="module" src="/static/marks.js"></script><script type="module" src="/static/sets.js"></script></main>',
    );
    expect(page).toMatch(
      /<p class="panel-rank">Gold 1 <span>58 \/ 100 Points<\/span><\/p>/,
    );
    expect(page).toContain(
      "Meilleure performance <strong>80 kg (1RM estimé)</strong>le 02/03/2026",
    );
    // Done on one date only: no line, even though the ranking ran on two dates.
    expect(page).toContain(
      "Une seule séance pour l&#39;instant, au 02/03/2026.",
    );
    expect(page).not.toMatch(/<svg class="chart (?!needed-chart)/);
    // Working sets only: the warm-up at 40 kg is left out. The session's own rank comes
    // from its best set, 60 kg × 8 at RIR 2 (80 kg), marked for screen readers too.
    expect(page).toContain(
      '<a class="session-date" href="/sessions/2026-03-02">02/03/2026</a><p class="session-rank">',
    );
    expect(withoutBoxes(page)).toContain(
      '<span>Gold 1 · 58 pts</span></p></div><ul class="set-list"><li class="best">60 kg × 8 · RIR 2<span class="visually-hidden"> (meilleure série)</span></li><li>60 kg × 7 · RIR 0,5</li></ul>',
    );
    // Each set holds the rank it gives alone and its estimate, for the box over it, and
    // opens the calculator filled with it, with the body weight of its day.
    const link =
      '<a class="set-link" href="/calculator?exercise=Bench+press&amp;mode=sets&amp;prev=Bench+press%7Csets&amp;load=60&amp;reps=7&amp;effort=0.5&amp;bodyweight=70" data-set-box="">';
    expect(page).toContain(
      `<li>${link}60 kg × 7 · RIR 0,5<span class="set-box visually-hidden"><span class="tip-date"> Rang de cette série </span><span class="tip-score"><svg class="plate"`,
    );
    const hint =
      '<span class="tip-hint" aria-hidden="true" data-touch="Toucher à nouveau pour ouvrir le calculateur" data-key="Entrée pour ouvrir le calculateur">Cliquer pour ouvrir le calculateur</span>';
    expect(page).toContain(
      `<strong>Silver 3 · 50 pts</strong></span><span class="tip-estimate"> 1RM estimé : 75 kg</span>${hint}</span></a></li>`,
    );
    expect(page).toContain(
      `<strong>Gold 1 · 58 pts</strong></span><span class="tip-estimate"> 1RM estimé : 80 kg</span>${hint}</span></a></li>`,
    );
    // The calculator ranks it as the box does.
    const calculator = await (
      await h.get(
        /href="(\/calculator\?[^"]*reps=7[^"]*)"/
          .exec(page)?.[1]
          ?.replaceAll("&amp;", "&") ?? "",
        cookie,
      )
    ).text();
    expect(calculator).toContain('name="reps" value="7"');
    expect(calculator).toContain('name="effort" value="0.5"');
    expect(calculator).toContain(
      '<p class="rank-name">Silver 3</p><p class="score"><strong>50</strong>',
    );
    expect(page).not.toContain("40 kg");
    // Below the sessions: what each rank needs at 70 kg, with the bench at Gold 1.
    const needed = page.slice(page.indexOf("<h2>Séances</h2>"));
    expect(needed).toContain("<h2>Ce qu&#39;il faut pour chaque rang</h2>");
    expect(needed.match(/<svg class="chart needed-chart /g)).toHaveLength(4);
    for (const family of ["Iron", "Bronze", "Champion", "Titan"]) {
      expect(needed).toContain(`>${family}</text>`);
    }
    expect(needed).toContain('<text class="end-label"');
    expect(needed).toContain(">Gold 1 · 58</text>");
    expect(needed).toContain('<rect class="current"');
    expect(needed).toContain(
      '<p class="next-rank">Prochain rang : Gold 2 à 81,9 kg</p>',
    );
    // A dashed line from the axis, where the current value is written.
    expect(needed).toContain('<line class="level" x1="78"');
    expect(needed).toMatch(
      /<text class="end-label" x="70" [^>]*>80 kg<\/text>/,
    );
    // The box of each column, written by the server for the chart script.
    expect(needed).toContain('data-needed="needed-data"');
    const json =
      /<script type="application\/json" id="needed-data">(.*?)<\/script>/s.exec(
        needed,
      )?.[1];
    const tips = JSON.parse(json ?? "null") as NeededTipData;
    expect(tips.current).toBe(9);
    expect(tips.columns[0]).toEqual({
      rank: "Iron 1",
      color: "#6b7076",
      start: "À partir de 0 kg",
      gap: { text: "Atteint", up: false },
    });
    expect(tips.columns[10]).toEqual({
      rank: "Gold 2",
      color: "#d4a017",
      start: "À partir de 81,9 kg",
      gap: { text: "+1,9 kg", up: true },
    });
    expect(
      page.match(/<script type="module" src="\/static\/chart.js">/g),
    ).toHaveLength(1);
  });

  it("says Top rank under the needed chart at the top rank", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const header = readFileSync(
      `${EXAMPLES_DIR}/hevy-workouts.csv`,
      "utf8",
    ).split("\n")[0];
    importSets(
      h.db,
      parseHevyExport(
        "later.csv",
        `${header ?? ""}\n"Push day","6 mars 2026, 18:00","6 mars 2026, 19:00","","Bench Press (Barbell)","","",0,"normal",300,8,"","",8\n`,
      ),
    );
    const page = await (await h.get("/exercise/Bench%20press", cookie)).text();
    const needed = page.slice(page.indexOf("<h2>Ce qu&#39;il faut"));
    expect(needed).toContain(">Titan</text>");
    expect(needed).toContain('<p class="next-rank">Rang maximal</p>');
    expect(needed).not.toContain("Prochain rang");
  });

  it("shows the share of lifters beaten by a ranked exercise only", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h, { uncertain: true });
    const data = loadRankingData(h.db);
    const bench = rankAt(data, latestSetDate(data)).rows.find(
      (r) => r.kind === "exercise" && r.exercise === "Bench press",
    );
    const percentile = bench?.kind === "exercise" ? bench.percentile : NaN;
    const ranked = await (
      await h.get("/exercise/Bench%20press", cookie)
    ).text();
    // Same rounding as the calculator, right under the rank.
    expect(ranked).toContain(
      `Points</span></p><p class="stronger">Plus fort que ~${String(Math.min(99, Math.round(percentile)))} %</p>`,
    );
    const unranked = await (await h.get("/exercise/Push-up", cookie)).text();
    expect(unranked).toContain("Non classé");
    expect(unranked).not.toContain('class="stronger"');
  });

  it("draws the rank at each session of the exercise, with its sets in the session box", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const header = readFileSync(
      `${EXAMPLES_DIR}/hevy-workouts.csv`,
      "utf8",
    ).split("\n")[0];
    importSets(
      h.db,
      parseHevyExport(
        "later.csv",
        `${header ?? ""}\n"Push day","6 mars 2026, 18:00","6 mars 2026, 19:00","","Bench Press (Barbell)","","",0,"normal",70,8,"","",8\n`,
      ),
    );
    const page = await (await h.get("/exercise/Bench%20press", cookie)).text();
    // One copy per range of widths, as on the history page, for the rank then the load.
    expect(page.match(/<svg class="chart (?!needed-chart)/g)).toHaveLength(8);
    expect(page).toContain("après 2 séances.");
    expect(page.match(/<svg class="chart [^>]*data-curve="0"/g)).toHaveLength(
      8,
    );
    expect(page.match(/data-chart="load-data"/g)).toHaveLength(4);
    // A switch shows one chart at a time, the rank chart first.
    expect(page).toContain(
      '<nav class="switch chart-switch" aria-label="Graphique">',
    );
    expect(page).toContain(
      '<a href="/exercise/Bench%20press" aria-current="true" data-pane="rank">',
    );
    expect(page).toContain('<div class="chart-pane" data-pane="rank">');
    expect(page).toContain(
      '<div class="chart-pane" data-pane="performance" hidden="">',
    );
    const chosen = await (
      await h.get("/exercise/Bench%20press?chart=performance", cookie)
    ).text();
    expect(chosen).toContain(
      '<a href="/exercise/Bench%20press?chart=performance" aria-current="true" data-pane="performance">',
    );
    expect(chosen).toContain(
      '<div class="chart-pane" data-pane="rank" hidden="">',
    );
    expect(chosen).toContain(
      '<div class="chart-pane" data-pane="performance">',
    );
    expect(page.indexOf('class="value-label"')).toBeGreaterThan(
      page.indexOf('class="rank-label'),
    );
    // The page loads the script once for both charts.
    expect(
      page.match(/<script type="module" src="\/static\/chart.js">/g),
    ).toHaveLength(1);
    const load =
      /<script type="application\/json" id="load-data">(.*?)<\/script>/s.exec(
        page,
      )?.[1];
    const loadData = JSON.parse(load ?? "null") as ChartData;
    expect(loadData.dates).toEqual(["02/03/2026", "06/03/2026"]);
    expect(loadData.scores?.[0]).toMatch(/ kg$/);
    expect(loadData.changes?.[0]).toEqual({
      text: "Première séance",
      trend: "same",
    });
    expect(loadData.sets?.[1]?.[0]).toMatch(/^70 kg × 8/);
    const json =
      /<script type="application\/json" id="chart-data">(.*?)<\/script>/s.exec(
        page,
      )?.[1];
    const data = JSON.parse(json ?? "null") as ChartData;
    expect(data.dates).toEqual(["02/03/2026", "06/03/2026"]);
    expect(data.curves).toHaveLength(1);
    expect(data.curves[0]?.points.map(([date]) => date)).toEqual([0, 1]);
    // Both charts open the day page of a session, as the Progress charts do.
    expect(data.links).toEqual([
      "/sessions/2026-03-02",
      "/sessions/2026-03-06",
    ]);
    expect(loadData.links).toEqual([
      "/sessions/2026-03-02",
      "/sessions/2026-03-06",
    ]);
    // The box lists the working sets of each day, written as on the page.
    expect(data.sets?.[0]).toEqual([
      "60 kg × 8 · RIR 2",
      "60 kg × 7 · RIR 0,5",
    ]);
    expect(data.sets?.[1]).toHaveLength(1);
    expect(data.sets?.[1]?.[0]).toMatch(/^70 kg × 8/);
    expect(data.exercises).toEqual([]);
    // Newest session first.
    expect(page.indexOf("06/03/2026</a>")).toBeLessThan(
      page.indexOf("02/03/2026</a>"),
    );
  });

  it("shows the load the ranking counts, with the one entered beside it", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    // Plates only were entered: the load rule adds the 8 kg EZ bar.
    const page = await (await h.get("/exercise/Barbell%20curl", cookie)).text();
    expect(withoutBoxes(page)).toContain(
      '<li class="best">38 kg × 10 · RIR 4<small> (30 kg saisi)</small>',
    );
  });

  it("writes repetitions and durations without a load", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const push = await (await h.get("/exercise/Push-up", cookie)).text();
    expect(withoutBoxes(push)).toContain(
      '<li class="best">15 rép. · RIR 3<span',
    );
    const plank = await (await h.get("/exercise/Plank", cookie)).text();
    expect(withoutBoxes(plank)).toContain(
      '<li class="best">1 min 15 s<span class="visually-hidden"> (meilleure série)</span></li><li>1 min</li>',
    );
  });

  it("explains an exercise without a rank", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h, { uncertain: true });
    const push = await (await h.get("/exercise/Push-up", cookie)).text();
    expect(push).toContain('<p class="panel-rank">Non classé</p>');
    // Each session gives the same reason, and no set is marked as the best.
    expect(push).toContain(
      `<p class="session-rank unranked">${lock(22)}Non classé · correspondance avec le standard`,
    );
    expect(push).not.toContain('class="best"');
    expect(push).toContain(
      '<p class="single">correspondance avec le standard : à confirmer</p>',
    );
    const running = await (await h.get("/exercise/Running", cookie)).text();
    expect(running).toContain("Aucune série dans les 28 derniers jours");
    expect(running).toContain("Aucune série enregistrée pour cet exercice.");
    expect(running).not.toContain('<svg class="chart');
  });

  it("gives the last rank of an exercise with no set in the window", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const header = readFileSync(
      `${EXAMPLES_DIR}/hevy-workouts.csv`,
      "utf8",
    ).split("\n")[0];
    // A late bench session moves the window past the push-ups of 2 March.
    importSets(
      h.db,
      parseHevyExport(
        "later.csv",
        `${header ?? ""}\n"Push day","9 avr. 2026, 18:00","9 avr. 2026, 19:00","","Bench Press (Barbell)","","",0,"normal",70,8,"","",8\n`,
      ),
    );
    const push = await (await h.get("/exercise/Push-up", cookie)).text();
    expect(push).toContain("Aucune série dans les 28 derniers jours");
    expect(push).toMatch(
      /<p class="last-rank"><svg.*?<\/svg><span>Dernier rang, au 02\/03\/2026 : Bronze \d · \d+ pts<\/span><\/p>/,
    );
    // The chart of what each rank needs, without a current rank to mark.
    expect(push).toContain('<svg class="chart needed-chart ');
    expect(push).not.toContain('<rect class="current"');
    expect(push).not.toContain('class="next-rank"');
    // Never ranked: nothing to recall.
    const running = await (await h.get("/exercise/Running", cookie)).text();
    expect(running).not.toContain("Dernier rang");
  });

  it("charts the performance of an exercise that never had a rank", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h, { uncertain: true });
    const header = readFileSync(
      `${EXAMPLES_DIR}/hevy-workouts.csv`,
      "utf8",
    ).split("\n")[0];
    importSets(
      h.db,
      parseHevyExport(
        "later.csv",
        [
          header ?? "",
          `"Push day","6 mars 2026, 18:00","6 mars 2026, 19:00","","Push Up","","",0,"normal","",20,"","",7`,
          `"Push day","6 mars 2026, 18:00","6 mars 2026, 19:00","","Bench Press (Barbell)","","",0,"normal",70,8,"","",8`,
        ].join("\n") + "\n",
      ),
    );
    const push = await (await h.get("/exercise/Push-up", cookie)).text();
    // RIR 3 makes 15 repetitions count as 18, then 20 at RIR 3 as 23.
    expect(push.match(/<svg class="chart [^>]*data-curve="0"/g)).toHaveLength(
      4,
    );
    expect(push).toContain(
      'aria-label="Push-up : 2 séances, de 18 rép. à 23 rép."',
    );
    expect(push).toContain('<text class="value-label"');
    const json =
      /<script type="application\/json" id="chart-data">(.*?)<\/script>/s.exec(
        push,
      )?.[1];
    const data = JSON.parse(json ?? "null") as ChartData;
    expect(data.dates).toEqual(["02/03/2026", "06/03/2026"]);
    expect(data.scores).toEqual(["18 rép.", "23 rép."]);
    expect(data.changes).toEqual([
      { text: "Première séance", trend: "same" },
      { text: "+5 rép.", trend: "up" },
    ]);
    expect(data.sets).toEqual([["15 rép. · RIR 3"], ["20 rép. · RIR 3"]]);
    // A ranked exercise draws its performance under its rank chart.
    const bench = await (await h.get("/exercise/Bench%20press", cookie)).text();
    expect(bench).toContain("après 2 séances.");
    expect(bench).toContain('class="value-label"');
    expect(bench).toContain('id="load-data"');
    // With one chart, no switch and nothing hidden.
    expect(push).not.toContain("chart-switch");
    expect(push).not.toContain("chart-pane");
    // Without a standard, nothing tells what each rank needs.
    expect(push).not.toContain("needed-chart");
  });

  it("writes one sentence for an exercise without a rank done once", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h, { uncertain: true });
    const push = await (await h.get("/exercise/Push-up", cookie)).text();
    expect(push).toContain(
      "Une seule séance pour l&#39;instant, au 02/03/2026.",
    );
    expect(push).not.toContain('<svg class="chart');
  });

  it("links to the calculator only for an exercise it offers", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h, { uncertain: true });
    const bench = await (await h.get("/exercise/Bench%20press", cookie)).text();
    const button =
      '<p class="calc-link"><a class="button quiet" href="/calculator?exercise=Bench%20press">Calculer pour cet exercice</a></p>';
    expect(bench).toContain(button);
    // Inside the rank card, not under the title.
    const card = bench.indexOf('<section class="panel');
    expect(card).toBeGreaterThan(-1);
    expect(bench.indexOf(button)).toBeGreaterThan(card);
    expect(bench.indexOf(button)).toBeLessThan(
      bench.indexOf("</section>", card),
    );
    // The calculator leaves Running out, so a link would open another exercise.
    const running = await (await h.get("/exercise/Running", cookie)).text();
    expect(running).not.toContain('class="calc-link"');
  });

  it("is linked from the home page, names with accents and slashes included", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h, { rename: "Développé couché/barre", uncertain: true });
    const home = await (await h.get("/", cookie)).text();
    const path = "/exercise/D%C3%A9velopp%C3%A9%20couch%C3%A9%2Fbarre";
    expect(home).toContain(`<a class="ex-link" href="${path}">`);
    // The exercises to check link to their page too.
    expect(home).toContain('<a href="/exercise/Push-up">Push-up</a> (Chest)');
    const page = await (await h.get(path, cookie)).text();
    expect(page).toContain("<h1>Développé couché/barre</h1>");
  });

  it("answers 404 for a name outside the catalog", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    for (const path of [
      "/exercise/Squat",
      // Named by a set, but missing from the catalog.
      "/exercise/Lat%20Pulldown%20(Cable)",
    ]) {
      const response = await h.get(path, cookie);
      expect(response.status).toBe(404);
      expect(await response.text()).toContain("Page introuvable");
    }
  });

  it("stays behind the login", async () => {
    const h = setup();
    await createAccount(h);
    seed(h);
    const response = await h.get("/exercise/Bench%20press");
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/login");
  });
});

describe("the records page", () => {
  const seed = (h: Harness, later = false) => {
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    importSets(h.db, readHevyExportFile(`${EXAMPLES_DIR}/hevy-workouts.csv`));
    if (!later) return;
    const header = readFileSync(
      `${EXAMPLES_DIR}/hevy-workouts.csv`,
      "utf8",
    ).split("\n")[0];
    importSets(
      h.db,
      parseHevyExport(
        "later.csv",
        `${header ?? ""}\n"Push day","6 mars 2026, 18:00","6 mars 2026, 19:00","","Bench Press (Barbell)","","",0,"normal",70,8,"","",8\n`,
      ),
    );
  };

  it("gives the padlock to a rank a record lacks and to a muscle without a rank", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const header = readFileSync(
      `${EXAMPLES_DIR}/hevy-workouts.csv`,
      "utf8",
    ).split("\n")[0];
    // The curl comes back after more than 28 days, so it had no rank on the session day
    // before its record; a later plank leaves Biceps without a current rank.
    importSets(
      h.db,
      parseHevyExport(
        "later.csv",
        [
          header ?? "",
          `"Core","10 avr. 2026, 18:00","10 avr. 2026, 19:00","","Plank","","",0,"normal","","","",60,""`,
          `"Arms","20 avr. 2026, 18:00","20 avr. 2026, 19:00","","Barbell Curl","","",0,"normal",45,10,"","",6`,
          `"Core","30 mai 2026, 18:00","30 mai 2026, 19:00","","Plank","","",0,"normal","","","",60,""`,
        ].join("\n") + "\n",
      ),
    );
    const page = await (await h.get("/records?by=muscle", cookie)).text();
    expect(page).toContain(`<summary>${lock(44)}<div><h3>Biceps</h3>`);
    expect(page).toContain(`<span class="was">${lock(18)}Non classé</span>`);
  });

  it("shows the latest session's records with the rank change, the gain and the previous best", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h, true);
    const response = await h.get("/records", cookie);
    expect(response.status).toBe(200);
    const page = await response.text();
    expect(page).toContain("<title>Records · Liftrank</title>");
    expect(page).toContain('aria-current="page"');
    expect(page).toContain(
      '<a href="/records" aria-current="true" data-swap=""><span>Séance</span></a><a href="/records?by=muscle" data-swap=""><span>Muscle</span></a>',
    );
    // The switch loads the other grouping in place.
    expect(page).toContain(
      '<script type="module" src="/static/swap.js"></script></main>',
    );
    expect(page).toContain(
      '<h2>06/03/2026</h2><p class="latest-sum">1 record · <span class="delta">+332 pts</span></p>',
    );
    // Gold 1 · 58 on the previous session day, Platinum 1 · 90 after: three ranks and 32 points.
    expect(page).toMatch(
      /<span class="record-name">Bench press<\/span><span class="rank-move"><span class="visually-hidden">Rang avant : <\/span><span class="was"><span class="rank-text">Gold 1<b>58<span class="visually-hidden"> Points<\/span><\/b><\/span><\/span><span class="arrow" aria-hidden="true">→<\/span><span class="visually-hidden">, après : <\/span><span class="rank-text">Platinum 1<b>90.*?<span class="delta">Rang supérieur · \+332 pts<\/span><\/span><span class="tile-perf"><span class="gain">\+13,3 kg<\/span> 93,3 kg<small>avant : 80 kg le 02\/03\/2026<\/small>/,
    );
    expect(page).not.toContain("Aucun record à la dernière séance");
    expect(page).not.toContain("Records précédents");
  });

  it("groups the records by muscle at ?by=muscle", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h, true);
    const page = await (await h.get("/records?by=muscle", cookie)).text();
    expect(page).toContain(
      '<a href="/records?by=muscle" aria-current="true" data-swap=""><span>Muscle</span></a>',
    );
    expect(page).not.toContain('class="latest');
    expect(page).toMatch(
      /<details class="card" open="" style="--rank:#[0-9a-f]{6}"><summary><svg class="plate".*?<h3>[^<]+<\/h3><p class="card-pts">1 record · <span class="delta">\+332 pts<\/span><\/p><\/div><\/summary><ul class="record-list"><li><a class="record-line" href="\/exercise\/Bench%20press"><span class="record-date">06\/03<\/span><span class="ex"><span>Bench press<\/span><small>93,3 kg<\/small><\/span><span class="gain">\+13,3 kg<\/span>/,
    );
  });

  it("groups by session for any other value of ?by", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h, true);
    const page = await (await h.get("/records?by=exercise", cookie)).text();
    expect(page).toContain(
      '<a href="/records" aria-current="true" data-swap=""><span>Séance</span></a>',
    );
    expect(page).toContain('<section class="latest ranked"');
  });

  it("says when the latest session set no record", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h, true);
    const header = readFileSync(
      `${EXAMPLES_DIR}/hevy-workouts.csv`,
      "utf8",
    ).split("\n")[0];
    importSets(
      h.db,
      parseHevyExport(
        "lighter.csv",
        `${header ?? ""}\n"Push day","8 mars 2026, 18:00","8 mars 2026, 19:00","","Bench Press (Barbell)","","",0,"normal",50,5,"","",8\n`,
      ),
    );
    const page = await (await h.get("/records", cookie)).text();
    expect(page).toContain("Aucun record à la dernière séance, le 08/03/2026.");
    expect(page).toContain("<h2>06/03/2026</h2>");
  });

  it("says when no record exists yet", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const page = await (await h.get("/records", cookie)).text();
    expect(page).toContain(
      "Aucun record pour l&#39;instant : il faut une séance qui bat une séance précédente du même exercice.",
    );
    expect(page).not.toContain('class="record-tiles"');
    expect(page).not.toContain('class="switch"');
  });

  it("stays behind the login", async () => {
    const h = setup();
    await createAccount(h);
    seed(h);
    const response = await h.get("/records");
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/login");
  });
});

describe("the export page", () => {
  const seed = (h: Harness) => {
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    importSets(h.db, readHevyExportFile(`${EXAMPLES_DIR}/hevy-workouts.csv`));
  };

  it("is linked from the settings page", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    const page = await (await h.get("/settings", cookie)).text();
    expect(page).toContain(
      `<a class="button quiet export-open" href="/export">${strings.settings.export.open}</a>`,
    );
  });

  it("lists the exercises under their muscle, in alphabetical order, all ticked", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const page = await (await h.get("/export", cookie)).text();
    expect(page).toContain('action="/export/print"');
    const names = [
      ...page.matchAll(/name="ex" value="([^"]+)" checked=""/g),
    ].map((m) => m[1]);
    // The exercise no name maps comes last, in a group of its own.
    expect(names).toEqual([
      "Plank",
      "Barbell curl",
      "Bench press",
      "Push-up",
      "Lat Pulldown (Cable)",
    ]);
    const muscles = [
      ...page.matchAll(/data-group="\d+"\/>([^<]+)<\/label>/g),
    ].map((m) => m[1]);
    expect(muscles).toEqual([
      "Abs",
      "Biceps",
      "Chest",
      strings.export.exercises.other,
    ]);
  });

  it("ticks every part but the body weight, and starts on the whole history", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const page = await (await h.get("/export", cookie)).text();
    for (const part of ["bests", "evolution", "sessions", "records"]) {
      expect(page).toContain(`name="part" value="${part}" checked=""`);
    }
    expect(page).toContain('name="part" value="bodyweight"/>');
    expect(page).toContain('name="period" value="all" checked=""');
    // No set is taken out of the ranking, so the box for them is absent.
    expect(page).not.toContain('name="removed"');
    expect(page).toContain('<input type="text" id="export-name" name="name"');
    // The arrow back to the choices needs it, or the choices come back unticked.
    expect(page).toContain('<script type="module" src="/static/back.js">');
  });

  it("prints the parts ticked, in their order, without any rank", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    // A second bench press session, so its chart has a line to draw.
    const header = readFileSync(
      `${EXAMPLES_DIR}/hevy-workouts.csv`,
      "utf8",
    ).split("\n")[0];
    importSets(
      h.db,
      parseHevyExport(
        "later.csv",
        `${header ?? ""}\n"Push day","6 mars 2026, 18:00","6 mars 2026, 19:00","","Bench Press (Barbell)","","",0,"normal",70,8,"","",8\n`,
      ),
    );
    const page = await (
      await h.get(
        "/export/print?part=records&part=bests&part=evolution&part=sessions&charts=1&tables=1&period=all",
        cookie,
      )
    ).text();
    const p = strings.export.parts;
    const titles = [...page.matchAll(/<h2>([^<]+)<\/h2>/g)].map((m) => m[1]);
    expect(titles).toEqual([p.bests, p.evolution, p.sessions, p.records]);
    expect(page).toContain(`<h1>${strings.export.doc.title}</h1>`);
    expect(page).toContain(strings.export.doc.all);
    expect(page).toContain('<svg class="chart only-narrow"');
    expect(page).toContain(strings.export.doc.single("04/03/2026"));
    expect(page).toContain('<button type="button" data-print="">');
    // The arrow back to the choices needs it, or the choices come back unticked.
    expect(page).toContain('<script type="module" src="/static/back.js">');
    for (const rank of rankLadder(readReferenceFiles(EXAMPLES_DIR).scale)) {
      expect(page).not.toContain(rank);
    }
  });

  it("adds the body weights and the name only when asked", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const without = await (
      await h.get("/export/print?part=bests", cookie)
    ).text();
    expect(without).not.toContain(
      `<h2>${strings.export.parts.bodyweight}</h2>`,
    );
    const page = await (
      await h.get("/export/print?part=bodyweight&name=Alex", cookie)
    ).text();
    expect(page).toContain(`<h1>${strings.export.doc.titleWith("Alex")}</h1>`);
    expect(page).toContain(`<h2>${strings.export.parts.bodyweight}</h2>`);
    expect(page).toContain(`<td>${strings.export.doc.kg(kgText(70))}</td>`);
  });

  it("leaves out the exercises skipped", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const all = await (await h.get("/export/print?part=bests", cookie)).text();
    expect(all).toContain("<td>Plank</td>");
    const page = await (
      await h.get("/export/print?part=bests&skip=Plank", cookie)
    ).text();
    expect(page).not.toContain("<td>Plank</td>");
    expect(page).toContain("<td>Bench press</td>");
  });

  it("says what is missing before the reference data", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    const page = await (await h.get("/export", cookie)).text();
    expect(page).toContain(strings.home.noReference.text);
    expect(page).not.toContain('<form method="get"');
  });

  it("stays behind the login", async () => {
    const h = setup();
    await createAccount(h);
    for (const path of ["/export", "/export/print?part=bests"]) {
      const response = await h.get(path);
      expect(response.status).toBe(303);
      expect(response.headers.get("location")).toBe("/login");
    }
  });
});

describe("logging out", () => {
  it("ends the session and clears the cookie", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    expect((await h.get("/", cookie)).status).toBe(200);

    const response = await h.form("/logout", {}, { cookie });
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/login");
    expect(response.headers.get("set-cookie")).toContain(`${SESSION_COOKIE}=;`);

    expect((await h.get("/", cookie)).status).toBe(302);
    expect(h.db.select().from(session).all()).toHaveLength(1);
  });

  it("ignores a session after seven days", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    h.wait(7 * 24 * 60 * 60);
    expect((await h.get("/", cookie)).status).toBe(302);
  });
});

describe("the import page", () => {
  const exampleFile = (name: string) =>
    new File([readFileSync(join(EXAMPLES_DIR, name))], name);
  const referenceFiles = () => Object.values(FILES).map(exampleFile);
  const hevy = () => exampleFile("hevy-workouts.csv");

  it("sends its old address to the new one, for a while only", async () => {
    const h = setup();
    await createAccount(h);
    const old = await h.get("/import");
    expect(old.status).toBe(302);
    expect(old.headers.get("location")).toBe("/data");
  });

  it("stays behind the login and is linked from the top bar", async () => {
    const h = setup();
    await createAccount(h);
    expect((await h.get("/data")).headers.get("location")).toBe("/login");
    const refused = await h.upload("/data/workouts", "file", [hevy()]);
    expect(refused.headers.get("location")).toBe("/login");
    expect(h.db.select().from(sets).all()).toHaveLength(0);

    const cookie = await loggedIn(h);
    const page = await (await h.get("/data", cookie)).text();
    expect(page).toMatch(
      /<a href="\/data" aria-current="page"><svg [^>]*><path [^>]*><\/path><\/svg><span>Données<\/span><\/a>/,
    );
    expect(page).toContain('enctype="multipart/form-data"');
    expect(page).toContain('<input id="reference" name="files" type="file"');
    // Each form sends to its card, so the answer opens scrolled to its result.
    expect(page).toContain('action="/data/workouts#workouts-card"');
    expect(page).toContain('<section id="workouts-card" class="form-card">');
    expect(page).toContain('action="/data/reference#reference-card"');
    expect(page).toContain('<section id="reference-card" class="form-card">');
  });

  it("loads the reference files, then imports the sessions and reports the counts", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    const loaded = await h.upload(
      "/data/reference",
      "files",
      referenceFiles(),
      {
        cookie,
      },
    );
    expect(loaded.status).toBe(200);
    const report = await loaded.text();
    expect(report).toContain("<p>8 fichiers chargés.</p>");
    expect(report).toMatch(/✓ exercises\.csv : \d+ exercices<\/li>/);
    expect(report).toContain(
      "✓ profile.json : 1 poids ajouté, 0 remplacé</li>",
    );

    const first = await h.upload("/data/workouts", "file", [hevy()], {
      cookie,
      referer: `${ORIGIN}/data`,
    });
    expect(first.status).toBe(200);
    const stored = h.db.select().from(sets).all().length;
    expect(stored).toBeGreaterThan(0);
    expect(await first.text()).toContain(
      `Import terminé : ${String(stored)} séries ajoutées, 0 modifiée, 0 déjà à jour.`,
    );
    const again = await h.upload("/data/workouts", "file", [hevy()], {
      cookie,
    });
    expect(await again.text()).toContain(
      `0 série ajoutée, 0 modifiée, ${String(stored)} déjà à jour.`,
    );
    expect(await (await h.get("/", cookie)).text()).toContain("Rang global");
  });

  it("merges the body weights by date, and asks before replacing one", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    const first = await h.upload("/data/reference", "files", referenceFiles(), {
      cookie,
    });
    expect(await first.text()).toContain(
      "✓ profile.json : 1 poids ajouté, 0 remplacé</li>",
    );
    await h.upload("/data/workouts", "file", [hevy()], { cookie });

    const profile = (weights: string) => [
      ...referenceFiles().filter((f) => f.name !== "profile.json"),
      new File([`{ "bodyweights": [${weights}] }`], "profile.json"),
    ];
    const changed = profile(
      '{ "date": "2026-01-01", "bodyweight": 72 }, { "date": "2026-03-01", "bodyweight": 71 }',
    );
    const stored = () => loadBodyweights(h.db).map((w) => w.bodyweight);

    const check = await h.upload(
      "/data/reference",
      "files",
      changed,
      { cookie },
      {
        check: "1",
      },
    );
    expect(check.status).toBe(200);
    const asked = await check.text();
    expect(asked).toContain('<dialog id="import-check"');
    expect(asked).toContain("<li>01/03/2026 : 71 kg</li>");
    expect(asked).toContain("<li>01/01/2026 : 70 kg → 72 kg</li>");
    expect(stored()).toEqual([70]);

    const refused = await h.upload("/data/reference", "files", changed, {
      cookie,
    });
    expect(refused.status).toBe(409);
    const box = await refused.text();
    expect(box).toContain(
      "Ces poids remplaceraient des poids déjà enregistrés.",
    );
    expect(box).toContain('<input type="checkbox" name="confirm" value="1"/>');
    expect(stored()).toEqual([70]);

    const confirmed = await h.upload(
      "/data/reference",
      "files",
      changed,
      { cookie },
      {
        confirm: "1",
      },
    );
    expect(confirmed.status).toBe(200);
    expect(await confirmed.text()).toContain(
      "✓ profile.json : 1 poids ajouté, 1 remplacé</li>",
    );
    expect(stored()).toEqual([72, 71]);

    const same = await h.upload(
      "/data/reference",
      "files",
      changed,
      { cookie },
      {
        check: "1",
      },
    );
    expect(await same.text()).not.toContain("<dialog");
  });

  it("warns that sessions before the first body weight stay unranked", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    const late = [
      ...referenceFiles().filter((f) => f.name !== "profile.json"),
      new File(
        ['{ "bodyweights": [{ "date": "2026-03-03", "bodyweight": 70 }] }'],
        "profile.json",
      ),
    ];
    await h.upload("/data/reference", "files", late, { cookie });
    await h.upload("/data/workouts", "file", [hevy()], { cookie });
    const warning =
      "Séance du 02/03/2026 non classée : aucun poids connu avant le 03/03/2026.";
    const check = await h.upload(
      "/data/reference",
      "files",
      late,
      { cookie },
      {
        check: "1",
      },
    );
    expect(await check.text()).toContain(warning);
    const again = await h.upload("/data/reference", "files", late, {
      cookie,
    });
    expect(await again.text()).toContain(warning);
  });

  it("loads the reference files without profile.json", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    const response = await h.upload(
      "/data/reference",
      "files",
      referenceFiles().filter((f) => f.name !== "profile.json"),
      { cookie },
    );
    expect(response.status).toBe(200);
    const report = await response.text();
    expect(report).toContain("<p>7 fichiers chargés.</p>");
    expect(report).not.toContain("✓ profile.json");
    expect(loadBodyweights(h.db)).toEqual([]);
  });

  it("lists the exercise names that no mapping covers", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    const csv = readFileSync(join(EXAMPLES_DIR, "hevy-workouts.csv"), "utf8");
    const [header, row] = csv.split("\n");
    const odd = new File(
      [
        `${header ?? ""}\n${(row ?? "").replace("Bench Press (Barbell)", "Mystery press")}\n`,
      ],
      "odd.csv",
    );
    const page = await (
      await h.upload("/data/workouts", "file", [odd], { cookie })
    ).text();
    expect(page).toContain("Exercices inconnus");
    expect(page).toContain("<li>Mystery press</li>");
  });

  it("imports a Liftrank CSV through the same form", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    const notes = new File(
      [readFileSync(join(EXAMPLES_DIR, "liftrank-workouts.csv"), "utf8")],
      "notes.csv",
    );
    const page = await (
      await h.upload("/data/workouts", "file", [notes], { cookie })
    ).text();
    expect(page).toContain(
      "Import terminé : 5 séries ajoutées, 0 modifiée, 0 déjà à jour.",
    );
    expect(page).not.toContain("Exercices inconnus");
  });

  it("refuses a broken export, an empty form and an unknown file name, changing nothing", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    const broken = await h.upload(
      "/data/workouts",
      "file",
      [new File(["title,nothing\n1,2\n"], "broken.csv")],
      { cookie },
    );
    expect(broken.status).toBe(400);
    const text = await broken.text();
    expect(text).toContain("Le fichier n&#39;a pas pu être importé.");
    expect(text).toContain("broken.csv: unknown format");
    expect(h.db.select().from(sets).all()).toHaveLength(0);

    const empty = await h.upload("/data/workouts", "file", [], { cookie });
    expect(empty.status).toBe(400);
    expect(await empty.text()).toContain("Choisissez au moins un fichier.");

    const unknown = await h.upload(
      "/data/reference",
      "files",
      [...referenceFiles(), new File(["x"], "notes.txt")],
      { cookie },
    );
    // The other files load: only the unknown name is refused.
    expect(unknown.status).toBe(200);
    const report = await unknown.text();
    expect(report).toContain("8 fichiers chargés, 1 refusé.");
    expect(report).toContain("<li>notes.txt : nom de fichier inattendu</li>");

    const nothing = await h.upload(
      "/data/reference",
      "files",
      [new File(["x"], "notes.txt")],
      { cookie },
    );
    expect(nothing.status).toBe(400);
    expect(await nothing.text()).toContain("0 fichier chargé, 1 refusé.");
  });

  it("loads the files sent alone and keeps the others", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    const first = await h.upload(
      "/data/reference",
      "files",
      [exampleFile("exercises.csv")],
      { cookie },
    );
    expect(first.status).toBe(200);
    const tiles = await first.text();
    expect(tiles).toContain("<p>1 fichier chargé.</p>");
    // The required files still missing say so on their tile.
    expect(tiles).toContain('<li class="slot missing" data-file="scale.json">');
    expect(tiles).toContain("Pas chargé : le classement en a besoin");
    expect(await (await h.get("/", cookie)).text()).toContain(
      "ne sont pas encore chargées",
    );

    await h.upload(
      "/data/reference",
      "files",
      ["load-rules.csv", "empty-weights.csv", "scale.json"].map(exampleFile),
      { cookie },
    );
    expect(await (await h.get("/", cookie)).text()).not.toContain(
      "ne sont pas encore chargées",
    );
    const page = await (await h.get("/data", cookie)).text();
    expect(page).toContain(
      '<li class="slot loaded" data-file="exercises.csv">',
    );
    expect(page).toContain(
      '<li class="slot empty" data-file="thresholds.csv">',
    );
  });

  it("refuses a faulty file alone, and a file relying on it", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    const exercises = readFileSync(join(EXAMPLES_DIR, "exercises.csv"), "utf8");
    const names = readFileSync(
      join(EXAMPLES_DIR, "exercise-names.csv"),
      "utf8",
    );
    const response = await h.upload(
      "/data/reference",
      "files",
      [
        new File(
          [`${exercises}Dip,Triceps,dip,weight,exact\n`],
          "exercises.csv",
        ),
        new File([`${names}hevy,Dips,Dip\n`], "exercise-names.csv"),
        new File(["equipment,weight_kg\nEZ bar,9\n"], "empty-weights.csv"),
      ],
      { cookie },
    );
    // empty-weights.csv was loaded before: the merge comes first, then "Apply".
    const merge = await response.text();
    expect(merge).toContain('id="import-merge"');
    const applied = await h.form("/data/reference", mergeForm(merge), {
      cookie,
    });
    expect(applied.status).toBe(200);
    const page = await applied.text();
    expect(page).toContain("1 fichier chargé, 2 refusés.");
    expect(page).toContain(
      '<li class="slot refused" data-file="exercises.csv">',
    );
    expect(page).toContain(
      "<li>exercise-names.csv: exercise &quot;Dip&quot; is not in exercises.csv</li>",
    );
    expect(page).toContain("✓ empty-weights.csv : 1 équipement</li>");
    expect(loadReferenceData(h.db).emptyWeights).toEqual(
      new Map([["EZ bar", 9]]),
    );
    expect(loadReferenceData(h.db).exercises.has("Dip")).toBe(false);
  });

  /** The example data with Bench press counted as Pecs by hand, noted. */
  function benchByHand(h: Harness) {
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    const saved = readReferenceFiles(EXAMPLES_DIR).exercises;
    const edited = new Map(saved);
    const bench = saved.get("Bench press");
    if (bench) edited.set("Bench press", { ...bench, muscle: "Pecs" });
    saveReferenceParts(
      h.db,
      { exercises: edited },
      [],
      diffNotes(
        FILES.exercises,
        partCells(FILES.exercises, { exercises: saved }),
        partCells(FILES.exercises, { exercises: edited }),
      ),
    );
  }
  const exercisesFile = (from: string, to: string) =>
    new File(
      [
        readFileSync(join(EXAMPLES_DIR, "exercises.csv"), "utf8").replace(
          from,
          to,
        ),
      ],
      "exercises.csv",
    );
  const benchMuscle = pickName(
    `cell:${FILES.exercises}:Bench press\u0000\u0000muscle`,
  );

  it("merges a file loaded before with a hand edit, saving nothing first", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    benchByHand(h);
    const sent = exercisesFile("Push-up,Chest", "Push-up,Triceps");
    const asked = await h.upload("/data/reference", "files", [sent], {
      cookie,
    });
    const merge = await asked.text();
    expect(merge).toContain('id="import-merge"');
    expect(merge).toContain("Bench press · muscle");
    expect(merge).toContain("Push-up · muscle");
    expect(loadReferenceParts(h.db).exercises?.get("Push-up")?.muscle).toBe(
      "Chest",
    );

    const applied = await h.form("/data/reference", mergeForm(merge), {
      cookie,
    });
    expect(applied.status).toBe(200);
    const saved = loadReferenceParts(h.db).exercises;
    expect(saved?.get("Bench press")?.muscle).toBe("Pecs");
    expect(saved?.get("Push-up")?.muscle).toBe("Triceps");
    expect(loadReferenceNotes(h.db)).toEqual([
      {
        file: FILES.exercises,
        rowKey: "Bench press",
        rowKey2: "",
        field: "muscle",
        kind: "changed",
        original: "Chest",
      },
    ]);
  });

  it("gives each file back as saved, and takes it again without asking", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    await h.upload("/data/reference", "files", referenceFiles(), { cookie });
    benchByHand(h);
    const saved = loadReferenceData(h.db);
    const page = await (await h.get("/data", cookie)).text();

    const files: File[] = [];
    for (const name of Object.values(FILES)) {
      expect(page).toContain(`href="/data/reference/${name}"`);
      const got = await h.get(`/data/reference/${name}`, cookie);
      expect(got.headers.get("content-disposition")).toBe(
        `attachment; filename="${name}"`,
      );
      files.push(new File([await got.text()], name));
    }
    const again = await h.upload("/data/reference", "files", files, { cookie });
    expect(again.status).toBe(200);
    expect(await again.text()).not.toContain('id="import-merge"');
    expect(loadReferenceData(h.db)).toEqual(saved);
    // The file now holds the hand edit, so nothing is left to note.
    expect(loadReferenceNotes(h.db)).toEqual([]);
  });

  it("offers no download for what could not be loaded back", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    saveReferenceParts(h.db, { percentileAnchors: [0, 20, 50] });
    const page = await (await h.get("/data", cookie)).text();
    expect(page).not.toContain('href="/data/reference/');
    for (const name of [...Object.values(FILES), "unknown.csv"]) {
      expect((await h.get(`/data/reference/${name}`, cookie)).status).toBe(404);
    }
  });

  it("keeps the downloads behind the login", async () => {
    const h = setup();
    await createAccount(h);
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    const refused = await h.get(`/data/reference/${FILES.exercises}`);
    expect(refused.headers.get("location")).toBe("/login");
  });

  it("sends the merge back until each conflict has a side", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    benchByHand(h);
    const sent = exercisesFile("Bench press,Chest", "Bench press,Back");
    const merge = await (
      await h.upload("/data/reference", "files", [sent], { cookie })
    ).text();
    expect(merge).toContain("Conflit : les deux côtés ont changé.");

    const refused = await h.form("/data/reference", mergeForm(merge), {
      cookie,
    });
    expect(refused.status).toBe(400);
    const again = await refused.text();
    expect(again).toContain("Choisissez un côté pour chaque point marqué.");
    expect(loadReferenceParts(h.db).exercises?.get("Bench press")?.muscle).toBe(
      "Pecs",
    );

    await h.form(
      "/data/reference",
      mergeForm(again, { [benchMuscle]: "file" }),
      { cookie },
    );
    expect(loadReferenceParts(h.db).exercises?.get("Bench press")?.muscle).toBe(
      "Back",
    );
    expect(loadReferenceNotes(h.db)).toEqual([]);
  });

  it("keeps the notes of a merged file that the check after Apply refuses", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    // Plank is linked to Running by hand, then a file drops Running.
    const saved = readReferenceFiles(EXAMPLES_DIR).exerciseNames;
    const edited = saved.map((n) =>
      n.name === "Plank" ? { ...n, exercise: "Running" } : n,
    );
    saveReferenceParts(
      h.db,
      { exerciseNames: edited },
      [],
      diffNotes(
        FILES.exerciseNames,
        partCells(FILES.exerciseNames, { exerciseNames: saved }),
        partCells(FILES.exerciseNames, { exerciseNames: edited }),
      ),
    );
    const notes = loadReferenceNotes(h.db);
    const names = new File(
      [readFileSync(join(EXAMPLES_DIR, "exercise-names.csv"), "utf8")],
      "exercise-names.csv",
    );
    // A file the second check accepts, so the load saves something.
    const weights = new File(
      [
        readFileSync(join(EXAMPLES_DIR, "empty-weights.csv"), "utf8").replace(
          "Training bar,0",
          "Training bar,1",
        ),
      ],
      "empty-weights.csv",
    );
    const merge = await (
      await h.upload(
        "/data/reference",
        "files",
        [exercisesFile("Running,Cardio,,,none\n", ""), names, weights],
        { cookie },
      )
    ).text();

    const applied = await h.form("/data/reference", mergeForm(merge), {
      cookie,
    });
    expect(applied.status).toBe(200);
    const parts = loadReferenceParts(h.db);
    expect(parts.emptyWeights?.get("Training bar")).toBe(1);
    expect(parts.exerciseNames).toEqual(edited);
    expect(parts.exercises?.has("Running")).toBe(true);
    expect(loadReferenceNotes(h.db)).toEqual(notes);
  });

  it("offers to edit a block taken whole after a conflict", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    await h.form(
      "/data/scale",
      new URLSearchParams({
        intent: "ceiling",
        ceiling: "other",
        otherCeiling: "97",
      }),
      { cookie },
    );
    const sent = new File(
      [
        readFileSync(join(EXAMPLES_DIR, "scale.json"), "utf8").replace(
          '"ceiling": null',
          '"ceiling": 98',
        ),
      ],
      "scale.json",
    );
    const merge = await (
      await h.upload("/data/reference", "files", [sent], { cookie })
    ).text();
    expect(merge).toContain("Pour mélanger les deux, choisissez un côté");

    const applied = await h.form(
      "/data/reference",
      mergeForm(merge, { [pickName(`block:${FILES.scale}`)]: "yours" }),
      { cookie },
    );
    const page = await applied.text();
    expect(page).toContain(
      'href="/data/scale" aria-label="Modifier scale.json"',
    );
    expect(loadReferenceParts(h.db).scale?.scale).toMatchObject({
      ceiling: 97,
    });
  });

  it("asks before removing the exercise names", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    const asked = await h.form(
      "/data/reference/remove",
      { file: "exercise-names.csv" },
      { cookie },
    );
    expect(await asked.text()).toContain("exercise-names.csv sera supprimé");
    expect(loadReferenceData(h.db).exerciseNames).not.toEqual([]);
    const response = await h.form(
      "/data/reference/remove",
      { file: "exercise-names.csv", confirm: "1" },
      { cookie },
    );
    expect(response.status).toBe(200);
    expect(await response.text()).toContain("exercise-names.csv supprimé.");
    expect(loadReferenceData(h.db).exerciseNames).toEqual([]);
  });

  it("asks before removing the thresholds and the anchors together", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    const asked = await h.form(
      "/data/reference/remove",
      { file: "percentile-anchors.json" },
      { cookie },
    );
    expect(asked.status).toBe(200);
    const page = await asked.text();
    expect(page).toContain("les deux seront supprimés");
    expect(page).toContain('<input type="hidden" name="confirm" value="1"/>');
    expect(loadReferenceData(h.db).percentileAnchors).not.toEqual([]);

    const removed = await h.form(
      "/data/reference/remove",
      { file: "percentile-anchors.json", confirm: "1" },
      { cookie },
    );
    expect(await removed.text()).toContain(
      "thresholds.csv et percentile-anchors.json supprimés.",
    );
    const data = loadReferenceData(h.db);
    expect(data.percentileAnchors).toEqual([]);
    expect(data.standards).toEqual(new Map());
  });

  it("refuses to remove a required file", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    const response = await h.form(
      "/data/reference/remove",
      { file: "exercises.csv" },
      { cookie },
    );
    expect(response.status).toBe(400);
    expect(await response.text()).toContain(
      "Ce fichier ne peut pas être supprimé ici.",
    );
    expect(loadReferenceData(h.db).exercises.size).toBeGreaterThan(0);
  });

  it("refuses an upload above the size limit", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    const big = new File(["x".repeat(65 * 1024)], "big.csv");
    const response = await h.upload("/data/workouts", "file", [big], {
      cookie,
    });
    expect(response.status).toBe(413);
    expect(await response.text()).toContain("Envoi trop volumineux");
  });

  it("refuses an upload from another site", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    const response = await h.upload("/data/workouts", "file", [hevy()], {
      cookie,
      origin: "http://evil.example",
      "sec-fetch-site": "cross-site",
    });
    expect(response.status).toBe(403);
    expect(h.db.select().from(sets).all()).toHaveLength(0);
  });
});

describe("forms sent in the background", () => {
  it("marks the settings and import forms for the swap script", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    const settings = await (await h.get("/settings", cookie)).text();
    for (const action of [
      "/settings/username#username-card",
      "/settings/password#password-card",
      "/theme#theme-card",
    ]) {
      expect(settings).toMatch(
        new RegExp(`<form method="post" action="${action}"[^>]* data-swap="">`),
      );
    }
    expect(settings).toContain(
      '<script type="module" src="/static/swap.js"></script><script type="module" src="/static/marks.js"></script><script type="module" src="/static/devices.js"></script><script type="module" src="/static/settings.js"></script><script type="module" src="/static/reveal.js"></script></main>',
    );
    const page = await (await h.get("/data", cookie)).text();
    expect(
      page.match(
        /enctype="multipart\/form-data" data-swap=""( data-check="")? data-pick="[a-z]*">/g,
      ),
    ).toHaveLength(2);
    // The reference form asks what its weights change before it is sent.
    expect(page).toContain(
      'action="/data/reference#reference-card" enctype="multipart/form-data" data-swap="" data-check="" data-pick="">',
    );
    expect(page).toContain(
      '<script type="module" src="/static/import.js"></script><script type="module" src="/static/swap.js"></script>',
    );
    // The button shows the import is running, since no page load shows it.
    expect(page).toContain(
      '<button type="submit" data-busy="Import en cours…">Importer les séances</button>',
    );
    expect(page).toContain(
      '<script type="module" src="/static/swap.js"></script></main>',
    );
  });
});

describe("the language switch", () => {
  const browser = (languages: string) => ({ "accept-language": languages });

  it("follows the languages the browser asks for, in their order", async () => {
    const h = setup();
    const lang = async (languages: string) =>
      (
        await (await h.get("/setup", undefined, browser(languages))).text()
      ).match(/<html lang="(\w+)"/)?.[1];
    expect(await lang("fr-FR,fr;q=0.9")).toBe("fr");
    expect(await lang("en-US,en;q=0.9")).toBe("en");
    // A German browser that lists French second gets French.
    expect(await lang("de-DE,de;q=0.9,fr;q=0.8,en;q=0.5")).toBe("fr");
    // Neither French nor English: English.
    expect(await lang("es")).toBe("en");
    expect(await lang("")).toBe("en");
    const page = await (
      await h.get("/setup", undefined, browser("en-GB"))
    ).text();
    expect(page).toContain(`<h1>${en.setup.title}</h1>`);
    // Detection alone writes no cookie, so "Auto" keeps following the browser.
    const response = await h.get("/setup", undefined, browser("en"));
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("offers Auto, English and Français on the settings page", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    const page = await (await h.get("/settings", cookie)).text();
    expect(page).toContain('<section id="language-card" class="form-card">');
    expect(page).toContain(
      '<form method="post" action="/language#language-card" class="theme language" data-swap="">',
    );
    expect(page).toContain('<div role="group" aria-label="Langue">');
    expect(page).toContain(
      '<button type="submit" name="language" value="auto" aria-pressed="true"><span class="tile-name"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">',
    );
    expect(page).toContain(
      '<button type="submit" name="language" value="en" aria-pressed="false" lang="en"><span class="tile-name"><svg class="flag" viewBox="0 0 60 40" width="21" height="14" aria-hidden="true">',
    );
    expect(page).toContain(
      '<button type="submit" name="language" value="fr" aria-pressed="false" lang="fr"><span class="tile-name"><svg class="flag" viewBox="0 0 3 2" width="21" height="14" aria-hidden="true">',
    );
    for (const name of ["Auto", "English", "Français"]) {
      expect(page).toContain(`</svg>${name}</span></button>`);
    }
    // English comes before Français.
    const auto = page.indexOf('value="auto"');
    const english = page.indexOf('value="en"');
    expect(auto).toBeLessThan(english);
    expect(english).toBeLessThan(page.indexOf('value="fr"'));
  });

  it("keeps the picked language in a cookie over the browser's", async () => {
    const h = setup();
    const session = await loggedIn(h);
    const response = await h.form(
      "/language",
      { language: "en", back: "/settings" },
      { cookie: session },
    );
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/settings");
    const set = response.headers.get("set-cookie") ?? "";
    expect(set).toContain("liftrank_language=en;");
    expect(set).toContain("Max-Age=31536000");
    expect(set).toContain("HttpOnly");
    expect(set).toContain("SameSite=Lax");
    expect(set).not.toContain("Secure");

    // The test browser asks for French; the cookie wins.
    const page = await (
      await h.get("/settings", `${session}; ${cookieOf(response)}`)
    ).text();
    expect(page).toContain('<html lang="en">');
    expect(page).toContain(`<h1>${en.settings.title}</h1>`);
    expect(page).toContain(`<span>${en.nav.ranking}</span>`);
    expect(page).toContain('value="en" aria-pressed="true"');
    expect(page).toContain('value="auto" aria-pressed="false"');
    // Its own name stays in its own language.
    expect(page).toContain("</svg>Français</span>");
    // Signed-out pages follow it too.
    expect(
      await (
        await h.get("/login", "liftrank_language=fr", browser("en"))
      ).text(),
    ).toContain('<html lang="fr">');
  });

  it("clears the cookie to follow the browser again, and never leaves the site", async () => {
    const h = setup();
    const auto = await h.form(
      "/language",
      { language: "auto", back: "/" },
      { cookie: "liftrank_language=en" },
    );
    expect(auto.headers.get("set-cookie")).toContain("liftrank_language=;");
    const odd = await h.form("/language", { language: "de", back: "/" });
    expect(odd.headers.get("set-cookie")).toContain("liftrank_language=;");
    for (const back of [
      "//evil.example",
      "/\\evil.example",
      "https://evil.example",
      "",
    ]) {
      const response = await h.form("/language", { language: "en", back });
      expect(response.headers.get("location")).toBe("/");
    }
    // An unknown cookie reads as no choice: the browser decides.
    expect(
      await (
        await h.get("/setup", "liftrank_language=de", browser("en"))
      ).text(),
    ).toContain('<html lang="en">');
  });

  it("writes numbers and dates in the British way in English", async () => {
    const h = setup();
    const session = await loggedIn(h);
    const saved = await h.form(
      "/settings/bodyweights",
      { date: "2026-01-01", bodyweight: "68.5" },
      { cookie: session },
    );
    const location = saved.headers.get("location") ?? "";
    const french = await (await h.get(location, session)).text();
    expect(french).toContain("Poids du 01/01/2026 ajouté : 68,5 kg.");
    const english = await (
      await h.get(location, `${session}; liftrank_language=en`)
    ).text();
    expect(english).toContain("Weight on 01/01/2026 added: 68.5 kg.");
  });
});

describe("the theme switch", () => {
  it("follows the device until a theme is picked", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    // The switch lives on the settings page, not in the top bar.
    expect(await (await h.get("/history", cookie)).text()).not.toContain(
      'action="/theme"',
    );
    const page = await (await h.get("/settings", cookie)).text();
    expect(page).toContain('<html lang="fr">');
    expect(page).toContain('<meta name="color-scheme" content="light dark"/>');
    expect(page).toContain(
      '<input type="hidden" name="back" value="/settings"/>',
    );
    expect(page).toContain('value="system" aria-pressed="true"');
    expect(page).toContain('value="dark" aria-pressed="false"');
    expect(page).toContain('<div role="group" aria-label="Thème">');
    // Each tile names its theme under a preview; the device one draws both themes.
    expect(page).toMatch(
      /value="system" aria-pressed="true"><span class="preview" aria-hidden="true"><span class="mock mock-light">.*?<span class="mock mock-dark">.*?<\/svg>Appareil<\/span><\/button>/s,
    );
    expect(page).toMatch(/<\/svg>Clair<\/span>/);
    expect(page).toMatch(/<\/svg>Sombre<\/span>/);
  });

  it("keeps the picked theme in a cookie and goes back to the page", async () => {
    const h = setup();
    const session = await loggedIn(h);
    const response = await h.form(
      "/theme",
      { theme: "dark", back: "/history" },
      { cookie: session },
    );
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/history");
    const set = response.headers.get("set-cookie") ?? "";
    expect(set).toContain("liftrank_theme=dark;");
    expect(set).toContain("Max-Age=31536000");
    expect(set).toContain("HttpOnly");
    expect(set).toContain("SameSite=Lax");

    const page = await (
      await h.get("/settings", `${session}; ${cookieOf(response)}`)
    ).text();
    expect(page).toContain('<html lang="fr" data-theme="dark">');
    expect(page).toContain('<meta name="color-scheme" content="dark"/>');
    expect(page).toContain('value="dark" aria-pressed="true"');
    expect(page).toContain('value="system" aria-pressed="false"');
    // Signed-out pages follow it too.
    expect(
      await (await h.get("/login", "liftrank_theme=light")).text(),
    ).toContain('<html lang="fr" data-theme="light">');
  });

  it("clears the cookie to follow the device again", async () => {
    const h = setup();
    const response = await h.form(
      "/theme",
      { theme: "system", back: "/" },
      { cookie: "liftrank_theme=dark" },
    );
    expect(response.headers.get("set-cookie")).toContain("liftrank_theme=;");
  });

  it("reads an unknown theme as the device one and never leaves the site", async () => {
    const h = setup();
    for (const back of [
      "//evil.example",
      "/\\evil.example",
      "https://evil.example",
      "",
    ]) {
      const response = await h.form("/theme", { theme: "dark", back });
      expect(response.headers.get("location")).toBe("/");
    }
    const odd = await h.form("/theme", { theme: "neon", back: "/" });
    expect(odd.headers.get("set-cookie")).toContain("liftrank_theme=;");
    expect(
      await (await h.get("/setup", "liftrank_theme=neon")).text(),
    ).toContain('<html lang="fr">');
  });

  it("styles the picked theme over the device setting", async () => {
    const h = setup();
    const css = await (await h.get("/static/style.css")).text();
    expect(css).toContain(':root:not([data-theme="light"]) {');
    expect(css).toContain(':root[data-theme="dark"] { color-scheme: dark;');
    expect(css).toContain(':root[data-theme="light"] { color-scheme: light; }');
  });
});

describe("protection and errors", () => {
  it("refuses a form posted from another site", async () => {
    const h = setup();
    await createAccount(h);
    const response = await h.form(
      "/login",
      { username: "Enoal", password: PASSWORD },
      { origin: "http://evil.example", "sec-fetch-site": "cross-site" },
    );
    expect(response.status).toBe(403);
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("serves the stylesheet", async () => {
    const h = setup();
    const response = await h.get("/static/style.css");
    expect(response.headers.get("content-type")).toBe(
      "text/css; charset=UTF-8",
    );
    expect(await response.text()).toContain("prefers-color-scheme: dark");
  });

  it("serves the chart script as plain JavaScript", async () => {
    const h = setup();
    const response = await h.get("/static/chart.js");
    expect(response.headers.get("content-type")).toBe(
      "text/javascript; charset=UTF-8",
    );
    const script = await response.text();
    expect(script).toContain("class SessionTip");
    expect(script).not.toContain("import type");
    expect(script).not.toContain(": SVGSVGElement");
  });

  it("serves the calculator script as plain JavaScript", async () => {
    const h = setup();
    const response = await h.get("/static/calculator.js");
    expect(response.headers.get("content-type")).toBe(
      "text/javascript; charset=UTF-8",
    );
    const script = await response.text();
    expect(script).toContain("class LiveCalculator");
    expect(script).not.toContain("type Trigger");
  });

  it("serves the swap script as plain JavaScript", async () => {
    const h = setup();
    const response = await h.get("/static/swap.js");
    expect(response.headers.get("content-type")).toBe(
      "text/javascript; charset=UTF-8",
    );
    const script = await response.text();
    expect(script).toContain("class PageSwap");
    expect(script).not.toContain("interface SwapState");
  });

  it("serves the back script as plain JavaScript", async () => {
    const h = setup();
    const response = await h.get("/static/back.js");
    expect(response.headers.get("content-type")).toBe(
      "text/javascript; charset=UTF-8",
    );
    const script = await response.text();
    expect(script).toContain("window.history.back()");
    expect(script).not.toContain("(): boolean");
  });

  it("serves the fonts from the instance, and only the listed files", async () => {
    const h = setup();
    const css = await (await h.get("/static/style.css")).text();
    expect(css).toContain(
      'font-family: "Barlow Condensed"; font-style: normal; font-weight: 800;',
    );
    expect(css).not.toContain("googleapis");
    const font = await h.get("/static/fonts/barlow-latin-400-normal.woff2");
    expect(font.status).toBe(200);
    expect(font.headers.get("content-type")).toBe("font/woff2");
    // Every WOFF2 file starts with the signature "wOF2".
    const bytes = new Uint8Array(await font.arrayBuffer());
    expect(new TextDecoder().decode(bytes.slice(0, 4))).toBe("wOF2");
    for (const path of [
      "/static/fonts/barlow-latin-300-normal.woff2",
      "/static/fonts/..%2F..%2Fpackage.json",
    ]) {
      expect((await h.get(path)).status).toBe(404);
    }
  });

  it("serves the icons to everyone, and links them from every page", async () => {
    const h = setup();
    const svg = await h.get("/favicon.svg");
    expect(svg.status).toBe(200);
    expect(svg.headers.get("content-type")).toBe(
      "image/svg+xml; charset=UTF-8",
    );
    const text = await svg.text();
    expect(text).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    expect(text).toContain('fill="#d4a017"');
    for (const [path, size] of [
      ["/favicon-32.png", 32],
      ["/apple-touch-icon.png", 180],
    ] as const) {
      const png = await h.get(path);
      expect(png.status).toBe(200);
      expect(png.headers.get("content-type")).toBe("image/png");
      // A PNG starts with an 8-byte signature, then the IHDR chunk: width and height at bytes 16 and 20.
      const view = new DataView(await png.arrayBuffer());
      expect(view.getUint32(0)).toBe(0x89504e47);
      expect([view.getUint32(16), view.getUint32(20)]).toEqual([size, size]);
    }
    const login = await (await h.get("/setup")).text();
    expect(login).toContain(
      '<link rel="icon" href="/favicon.svg" type="image/svg+xml"/>',
    );
    expect(login).toContain(
      '<link rel="icon" href="/favicon-32.png" type="image/png" sizes="32x32"/>',
    );
    expect(login).toContain(
      '<link rel="apple-touch-icon" href="/apple-touch-icon.png"/>',
    );
  });

  it("answers an unknown path with a French 404 page", async () => {
    const h = setup();
    const response = await h.get("/nothing-here");
    expect(response.status).toBe(404);
    const page = await response.text();
    expect(page).toContain(strings.notFound.message);
    expect(page).toContain('<main class="narrow center">');
    expect(page).toMatch(
      /<div class="lost"><svg class="plate locked".*?<p class="big-code">404<\/p><\/div><h1>Page introuvable<\/h1>/,
    );
    expect(page).toContain(
      '<a class="button" href="/">Retour au classement</a>',
    );
  });

  it("shows a server error the same way, with its code", async () => {
    const page = String(
      await MessagePage({
        code: 500,
        title: strings.error.title,
        message: strings.error.message,
      }),
    );
    expect(page).toContain('<p class="big-code">500</p></div><h1>Erreur</h1>');
    expect(page).toContain('<p class="muted">Une erreur est survenue.</p>');
  });
});

describe("the calculator page", () => {
  const seed = (h: Harness, sets = true) => {
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    if (sets) {
      importSets(h.db, readHevyExportFile(`${EXAMPLES_DIR}/hevy-workouts.csv`));
    }
  };

  it("opens on the best set of an exercise and ranks it", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const response = await h.get("/calculator?exercise=Bench%20press", cookie);
    expect(response.status).toBe(200);
    const page = await response.text();
    expect(page).toContain("<title>Calculer un rang · Liftrank</title>");
    expect(page).toContain("<h1>Calculer un rang</h1>");
    expect(page).toMatch(
      /<a href="\/calculator" aria-current="page"><svg [^>]*><path [^>]*><\/path><\/svg><span>Calculer<\/span><\/a>/,
    );
    expect(page).toContain('<option value="Bench press" selected="">');
    expect(page).not.toContain('<option value="Running"');
    expect(page).toMatch(/name="load" value="60"/);
    expect(page).toMatch(/name="reps" value="8"/);
    expect(page).toMatch(/name="effort" value="2"/);
    expect(page).toContain('<p class="rank-name">');
    expect(page).toContain("Votre meilleure série du 02/03/2026.");
    expect(page).toContain("<h2>Paliers de cet exercice</h2>");
    // What each rank needs comes before the tiers, its columns pressing their rows.
    expect(page).toMatch(
      /<h2>Ce qu&#39;il faut pour chaque rang<\/h2>.*<h2>Paliers de cet exercice<\/h2>/s,
    );
    expect(page).toContain('data-press="tier-"');
    expect(page).toContain("Cliquer pour essayer ce palier");
    // The notes explain the measure of this exercise, and name no source.
    expect(page).toMatch(
      /<section class="method-notes"><h2>Comment c&#39;est calculé<\/h2><p>1RM estimé = charge × \(1 \+ \(reps \+ RIR\) \/ 30\), la formule d&#39;Epley\..*?<\/p><p>Un RIR au-delà de 4 compte comme 4\.<\/p><p>Il sert à se comparer.*?<\/p><p>Plus fort que ~X % : .*?<\/p><\/section>/,
    );
    expect(page).not.toContain("Max estimé = répétitions");
    // A load typed as it is counted needs no hint, and only the import page names Hevy.
    expect(page).not.toContain('id="calc-load-hint"');
    expect(page).not.toContain("Hevy");
    // The live script swaps the grid, so the status it fills sits outside it.
    expect(page).toMatch(
      /<\/div><p id="calc-status" class="visually-hidden" role="status"><\/p><script type="module" src="\/static\/calculator.js"><\/script>/,
    );
  });

  it("remembers the exercise it showed", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const response = await h.get("/calculator?exercise=Bench%20press", cookie);
    expect(response.headers.get("set-cookie")).toMatch(
      /^liftrank_calc_exercise=Bench%20press; Max-Age=31536000; Path=\/; HttpOnly; SameSite=Lax$/,
    );
  });

  it("opens on the remembered exercise when the address names none", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const page = await (
      await h.get(
        "/calculator",
        `${cookie}; liftrank_calc_exercise=Bench%20press`,
      )
    ).text();
    expect(page).toContain('<option value="Bench press" selected="">');
    expect(page).toMatch(/name="load" value="60"/);
  });

  it("opens on the first exercise when the remembered one is gone", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const selected = (page: string) =>
      /<option value="([^"]+)" selected="">/.exec(page)?.[1];
    const first = selected(await (await h.get("/calculator", cookie)).text());
    // Not the exercise of the test above, so that one proves the cookie.
    expect(first).toMatch(/./);
    expect(first).not.toBe("Bench press");
    const page = await (
      await h.get("/calculator", `${cookie}; liftrank_calc_exercise=Gone`)
    ).text();
    expect(selected(page)).toBe(first);
  });

  it("explains the estimate of a bodyweight exercise", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const page = await (
      await h.get("/calculator?exercise=Push-up", cookie)
    ).text();
    expect(page).toContain(
      "<p>Max estimé = répétitions + RIR. RIR vide : 0, jusqu&#39;à l&#39;échec.</p><p>Un RIR au-delà de 4 compte comme 4.</p><p>Avec un lest : la formule d&#39;Epley est appliquée au poids de corps plus le lest, puis ramenée en répétitions au poids du corps.</p><p>Plus fort que ~X %",
    );
    expect(page).not.toContain("1RM estimé = charge");
  });

  it("takes an added load on a bodyweight exercise, its tiers in repetitions", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const blank = await (
      await h.get("/calculator?exercise=Push-up", cookie)
    ).text();
    expect(blank).toContain(">Lest (kg)</label>");
    expect(blank).toContain("Vide ou 0 : sans lest.");
    const page = await (
      await h.get(
        "/calculator?exercise=Push-up&prev=Push-up%7Csets&added=8&reps=10&effort=4&bodyweight=70",
        cookie,
      )
    ).text();
    expect(page).toMatch(/name="added" value="8"/);
    expect(page).toContain("Répétitions minimales avec 8 kg de lest, à RIR 4.");
  });

  it("sets an out-of-range value back to its limit, with a note under the field", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const typed =
      "/calculator?exercise=Bench%20press&prev=Bench%20press%7Csets&prevUnit=rir&unit=rir&load=60&reps=8&effort=12&bodyweight=70";
    const page = await (await h.get(typed, cookie)).text();
    expect(page).toMatch(
      /<input id="calc-effort" name="effort" value="10" [^>]*aria-describedby="calc-effort-hint calc-effort-note calc-effort-cap"\/>/,
    );
    expect(page).toContain(
      '<p class="hint field-note" id="calc-effort-note">Ramené à 10, le maximum.</p>',
    );
    expect(page).not.toContain('id="form-error"');
    // RIR 10 is kept but ranks as 4, which the second note says.
    expect(page).toContain(
      '<p class="hint field-note" id="calc-effort-cap">Compte comme RIR 4 : au-delà, le classement ne fait pas de différence.</p>',
    );
    const rpe = await (
      await h.get(
        "/calculator?exercise=Bench%20press&prev=Bench%20press%7Csets&prevUnit=rpe&unit=rpe&load=60&reps=8&effort=5&bodyweight=70",
        cookie,
      )
    ).text();
    expect(rpe).toContain(
      '<p class="hint field-note" id="calc-effort-cap">Compte comme RPE 6 : en dessous, le classement ne fait pas de différence.</p>',
    );
    expect(rpe).not.toContain("calc-effort-note");
    // While typing, the live script asks with live=1: the value stays and the result dims.
    const live = await (await h.get(`${typed}&live=1`, cookie)).text();
    expect(live).toMatch(/name="effort" value="12"/);
    expect(live).toContain('id="form-error"');
    expect(live).not.toContain("field-note");
  });

  it("says when the load gets the weight of an empty bar", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    // Back to 2026-02-01, while the example rule adds the EZ bar to the Barbell curl.
    h.wait(
      (Date.parse("2026-02-01T10:00:00Z") -
        Date.parse("2026-11-04T10:00:00Z")) /
        1000,
    );
    const page = await (
      await h.get("/calculator?exercise=Barbell%20curl", cookie)
    ).text();
    expect(page).toContain(
      '<p class="hint" id="calc-load-hint">8 kg de EZ bar sont ajoutés à la charge.</p>',
    );
  });

  it("offers the best set again once the form shows something else", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const opened = await (
      await h.get("/calculator?exercise=Bench%20press", cookie)
    ).text();
    expect(opened).not.toContain('class="restore"');
    expect(opened).not.toContain('id="calc-restore"');
    const typed = await (
      await h.get(
        "/calculator?exercise=Bench%20press&prev=Bench%20press%7Csets&prevUnit=rir&unit=rpe&load=100&reps=3&effort=9&bodyweight=80",
        cookie,
      )
    ).text();
    // Its own form, so Enter in a field still presses the calculate button.
    expect(typed).toMatch(
      /<\/div><\/div><button type="submit" form="calc-restore" class="restore"><svg [^>]*><path [^>]*><\/path><\/svg>Revenir à votre meilleure série du 02\/03\/2026<\/button><button type="submit">Calculer<\/button>/,
    );
    expect(typed).toContain(
      '<form id="calc-restore" method="get" action="/calculator" hidden=""><input type="hidden" name="exercise" value="Bench press"/><input type="hidden" name="mode" value="sets"/><input type="hidden" name="restore" value="1"/></form>',
    );
    const restored = await (
      await h.get(
        "/calculator?exercise=Bench%20press&prev=Bench%20press%7Csets&prevUnit=rir&unit=rpe&load=100&reps=3&effort=9&bodyweight=80&restore=1",
        cookie,
      )
    ).text();
    expect(restored).toMatch(/name="load" value="60"/);
    expect(restored).toMatch(/name="effort" value="2"/);
    expect(restored).toMatch(/name="unit" value="rir" checked=""/);
    expect(restored).not.toContain('class="restore"');
  });

  it("puts − and + beside each field, with its step and limits", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const page = await (
      await h.get("/calculator?exercise=Bench%20press", cookie)
    ).text();
    expect(page).toMatch(
      /<div class="stepper" data-step="1" data-min="0" data-max="1000"><button type="button" class="step-down" id="calc-load-down" aria-label="Diminuer la charge" aria-controls="calc-load">−<\/button><input id="calc-load" name="load"[^>]*><button type="button" class="step-up" id="calc-load-up" aria-label="Augmenter la charge" aria-controls="calc-load">\+<\/button><\/div>/,
    );
    // An empty effort means to failure, so its buttons start from RIR 0.
    expect(page).toContain(
      '<div class="stepper" data-step="0.5" data-min="0" data-max="10" data-empty="0">',
    );
    const rpe = await (
      await h.get(
        "/calculator?exercise=Bench%20press&prev=Bench%20press%7Csets&prevUnit=rir&unit=rpe&load=60&reps=8&effort=&bodyweight=70",
        cookie,
      )
    ).text();
    expect(rpe).toContain(
      '<div class="stepper" data-step="0.5" data-min="0" data-max="10" data-empty="10">',
    );
  });

  it("points to the fields out of range", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const page = await (
      await h.get(
        "/calculator?exercise=Bench%20press&prev=Bench%20press%7Csets&prevUnit=rir&unit=rir&load=abc&reps=8&effort=&bodyweight=70",
        cookie,
      )
    ).text();
    expect(page).toContain("<li>Charge (kg) : un nombre, comme 82,5.</li>");
    expect(page).toMatch(/name="load" value="abc"[^>]*aria-invalid="true"/);
    expect(page).not.toContain('<p class="rank-name">');
  });

  it("works without sets, with an empty form", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h, false);
    const page = await (await h.get("/calculator", cookie)).text();
    expect(page).toContain('<select id="calc-exercise" name="exercise">');
    expect(page).not.toContain('<p class="rank-name">');
  });

  it("asks for the reference data first", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    const page = await (await h.get("/calculator", cookie)).text();
    expect(page).toContain(html(strings.home.noReference.text));
  });

  it("stays behind the login", async () => {
    const h = setup();
    await createAccount(h);
    const response = await h.get("/calculator");
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/login");
  });
});

describe("a weight entered after the last session", () => {
  // The example weighs 70 kg from 2026-01-01; its last session is on 2026-03-04.
  const seed = (h: Harness, later?: number) => {
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    importSets(h.db, readHevyExportFile(`${EXAMPLES_DIR}/hevy-workouts.csv`));
    if (later !== undefined) {
      mergeBodyweights(h.db, [{ date: "2026-10-01", bodyweight: later }]);
    }
  };
  const note = (day: string) =>
    `<p class="hint gap-note">Le graphique classe chaque séance avec le poids de ce jour-là (70 kg le ${day}). Les rangs actuels utilisent le dernier poids, 95 kg le 01/10/2026.</p>`;

  it("ranks the home page and the exercise page with the latest weight", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h, 95);
    const current = rankAt(loadRankingData(h.db), "2026-03-04", {
      bodyweightDate: "2026-10-01",
    });
    const overall = current.rows.find((r) => r.kind === "overall");
    if (overall?.kind !== "overall")
      throw new Error("Expected an overall rank");
    expect(overall.rank).not.toBe("Gold 1");
    const home = await (await h.get("/", cookie)).text();
    expect(home).toContain(`<p class="rank-name">${overall.rank}</p>`);
    const bench = current.rows.find(
      (r) => r.kind === "exercise" && r.exercise === "Bench press",
    );
    if (bench?.kind !== "exercise") throw new Error("Expected a bench rank");
    const exercise = await (
      await h.get("/exercise/Bench%20press", cookie)
    ).text();
    expect(exercise).toContain(`<p class="panel-rank">${bench.rank} <span>`);
  });

  it("keeps each day's weight on the charts and explains the gap under them", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h, 95);
    const history = await (await h.get("/history", cookie)).text();
    expect(history).toMatch(/puis Gold 1 - 55 Points après 2 séances\."/);
    expect(history).toContain(note("04/03/2026"));
    const exercise = await (
      await h.get("/exercise/Bench%20press", cookie)
    ).text();
    // An exercise's chart ends on its own last session, the 2nd for Bench press.
    expect(exercise).toContain(note("02/03/2026"));
  });

  it("says nothing when the latest weight is the one of the last session", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h, 70);
    for (const path of ["/history", "/exercise/Bench%20press"]) {
      expect(await (await h.get(path, cookie)).text()).not.toContain(
        "gap-note",
      );
    }
  });
});

describe("the body weights on the settings page", () => {
  const add = (h: Harness, cookie: string, date: string, bodyweight: string) =>
    h.form("/settings/bodyweights", { date, bodyweight }, { cookie });
  const row = (
    h: Harness,
    cookie: string,
    date: string,
    fields: Record<string, string>,
  ) => h.form(`/settings/bodyweights/${date}`, fields, { cookie });
  const follow = async (h: Harness, cookie: string, response: Response) => {
    expect(response.status).toBe(303);
    return (await h.get(response.headers.get("location") ?? "", cookie)).text();
  };

  it("needs a login", async () => {
    const h = setup();
    await createAccount(h);
    const response = await add(h, "", "2026-10-11", "68");
    expect(response.headers.get("location")).toBe("/login");
    expect(loadBodyweights(h.db)).toEqual([]);
  });

  it("starts empty, with today in the add form", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    const page = await (await h.get("/settings", cookie)).text();
    expect(page).toContain(
      '<section id="bodyweight-card" class="form-card bodyweight-card">',
    );
    expect(page).toContain('action="/settings/bodyweights#bodyweight-card"');
    expect(page).toMatch(
      /id="bodyweight-date" name="date" type="date" max="2026-11-04" value="2026-11-04"/,
    );
    expect(page).toContain("Aucun poids enregistré.");
    // No session yet: nothing is left unranked, so no alert.
    expect(page).not.toContain('class="alert"');
  });

  it("adds, edits and deletes a weight, each saved with its date", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    const added = await add(h, cookie, "2026-10-11", "68");
    expect(added.headers.get("location")).toBe(
      "/settings?weight=added&date=2026-10-11&kg=68",
    );
    let page = await follow(h, cookie, added);
    expect(page).toContain("Poids du 11/10/2026 ajouté : 68 kg.");
    expect(page).toContain(
      'action="/settings/bodyweights/2026-10-11#bodyweight-card"',
    );
    expect(page).toMatch(
      /id="bodyweight-2026-10-11" name="bodyweight"[^>]*value="68"/,
    );

    // A date already holding a weight is refused: the list changes it.
    const taken = await add(h, cookie, "2026-10-11", "70");
    expect(taken.status).toBe(409);
    expect(await taken.text()).toContain(
      html(
        "Un poids existe déjà le 11/10/2026 (68 kg) : modifiez-le dans la liste.",
      ),
    );

    await add(h, cookie, "2026-10-25", "69");
    page = await (await h.get("/settings", cookie)).text();
    // Newest first.
    expect(page.indexOf("bodyweight-2026-10-25")).toBeLessThan(
      page.indexOf("bodyweight-2026-10-11"),
    );

    page = await follow(
      h,
      cookie,
      await row(h, cookie, "2026-10-11", {
        intent: "save",
        bodyweight: "68,5",
      }),
    );
    expect(page).toContain("Poids du 11/10/2026 enregistré : 68,5 kg.");
    page = await follow(
      h,
      cookie,
      await row(h, cookie, "2026-10-11", { intent: "delete", bodyweight: "" }),
    );
    expect(page).toContain("Poids du 11/10/2026 supprimé (68,5 kg).");
    expect(loadBodyweights(h.db)).toEqual([
      { date: "2026-10-25", bodyweight: 69 },
    ]);

    const gone = await row(h, cookie, "2026-10-11", { intent: "delete" });
    expect(gone.status).toBe(404);
    expect(await gone.text()).toContain(
      "Aucun poids enregistré le 11/10/2026.",
    );
    expect(
      (await row(h, cookie, "2026-02-30", { intent: "delete" })).status,
    ).toBe(404);
  });

  it("refuses a date in the future and a weight out of range, keeping what was typed", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    const future = await add(h, cookie, "2026-11-05", "68");
    expect(future.status).toBe(400);
    let page = await future.text();
    expect(page).toContain("La date ne peut pas être dans le futur.");
    expect(page).toMatch(
      /id="bodyweight-date" name="date" type="date" max="2026-11-04" value="2026-11-05" required="" aria-invalid="true"/,
    );
    const heavy = await add(h, cookie, "2026-11-01", "68.25");
    expect(heavy.status).toBe(400);
    page = await heavy.text();
    expect(page).toContain(
      "Le poids doit être compris entre 1 et 500 kg, au dixième près.",
    );
    expect(page).toMatch(/value="68.25" required="" aria-invalid="true"/);

    await add(h, cookie, "2026-11-01", "68");
    const edit = await row(h, cookie, "2026-11-01", {
      intent: "save",
      bodyweight: "0",
    });
    expect(edit.status).toBe(400);
    expect(await edit.text()).toMatch(
      /id="bodyweight-2026-11-01"[^>]*value="0" required="" aria-invalid="true"/,
    );
    expect(loadBodyweights(h.db)).toEqual([
      { date: "2026-11-01", bodyweight: 68 },
    ]);
  });

  it("says which sessions no weight covers, and fills the add form with the first", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    importSets(h.db, readHevyExportFile(`${EXAMPLES_DIR}/hevy-workouts.csv`));
    let page = await (await h.get("/settings", cookie)).text();
    expect(page).toContain(
      html("Aucun poids de corps enregistré : aucune séance n'est classée."),
    );
    expect(page).toContain(
      '<a class="button quiet" href="/settings?fill=2026-03-02#bodyweight-card" data-swap="">Ajouter un poids à cette date</a>',
    );
    page = await (await h.get("/settings?fill=2026-03-02", cookie)).text();
    expect(page).toMatch(
      /id="bodyweight-date" name="date" type="date" max="2026-11-04" value="2026-03-02"/,
    );

    await add(h, cookie, "2026-03-03", "70");
    page = await (await h.get("/settings", cookie)).text();
    expect(page).toContain(
      html(
        "Séance du 02/03/2026 non classée : aucun poids connu avant le 03/03/2026.",
      ),
    );
    await add(h, cookie, "2026-03-02", "70");
    page = await (await h.get("/settings", cookie)).text();
    expect(page).not.toContain('class="alert"');
  });

  it("dates the weight stored before weights had dates", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    importSets(h.db, readHevyExportFile(`${EXAMPLES_DIR}/hevy-workouts.csv`));
    h.db.insert(profile).values({ id: 1, bodyweight: 68 }).run();
    let page = await (await h.get("/settings", cookie)).text();
    expect(page).toContain(
      "Un poids sans date (68 kg) ne compte pas : donnez-lui une date.",
    );
    // The first session the weight would cover is offered.
    expect(page).toMatch(
      /id="undated-date" name="date" type="date" max="2026-11-04" value="2026-03-02"/,
    );

    const dated = await h.form(
      "/settings/undated-bodyweight",
      { date: "2026-03-01" },
      { cookie },
    );
    page = await follow(h, cookie, dated);
    expect(page).toContain("Poids sans date daté du 01/03/2026 : 68 kg.");
    expect(page).not.toContain("Un poids sans date");
    expect(loadBodyweights(h.db)).toEqual([
      { date: "2026-03-01", bodyweight: 68 },
    ]);
    const again = await h.form(
      "/settings/undated-bodyweight",
      { date: "2026-03-01" },
      { cookie },
    );
    expect(again.status).toBe(409);
    expect(await again.text()).toContain("Aucun poids sans date à dater.");
  });
});

describe("the sessions page", () => {
  const seed = (h: Harness) => {
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    importSets(h.db, readHevyExportFile(`${EXAMPLES_DIR}/hevy-workouts.csv`));
  };

  it("gives the padlock to the exercises of a day page that have no rank", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const page = await (await h.get("/sessions/2026-03-02", cookie)).text();
    // No mapping links the Hevy name to a known exercise.
    expect(page).toContain(
      `<span class="day-exercise">Lat Pulldown (Cable)</span></div><p class="session-rank unranked">${lock(22)}Non classé · exercice inconnu</p>`,
    );
  });

  it("shows the month of the latest session in a calendar, then its sessions", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const response = await h.get("/sessions", cookie);
    expect(response.status).toBe(200);
    const page = await response.text();
    expect(page).toContain("<title>Séances · Liftrank</title>");
    expect(page).toMatch(
      /<a href="\/sessions" aria-current="page">.*?<span>Séances<\/span>/,
    );
    // One month of sessions: neither arrow leads anywhere.
    expect(page).toContain(
      '<span class="month-link" aria-hidden="true">‹</span><h2 id="calendar-title">Mars 2026</h2><span class="month-link" aria-hidden="true">›</span>',
    );
    expect(page).toContain(
      '<td class="session" style="--rank:#d4a017;--glow-l:43;--glow-d:26"><a class="cal-link" href="/sessions/2026-03-04"><span class="cal-num">4</span><span class="cal-change" aria-hidden="true">+244</span><span class="visually-hidden">séance, Gold 1, Rang supérieur · +244 pts</span></a></td>',
    );
    expect(page).toContain(
      '<a class="entry-date" href="/sessions/2026-03-04">mer. 4 mars<span class="entry-time"> · 07:30</span></a><span class="entry-change up">Rang supérieur · +244 pts</span></p><p class="entry-rank">Gold 1 · 55 pts</p><p class="entry-count">2 exercices · 3 séries</p><p class="entry-keep next">Compte jusqu&#39;à votre prochaine séance</p><ul class="entry-muscles"><li>Abs</li><li>Biceps</li></ul>',
    );
    expect(page).toContain(
      '<span class="entry-change same">Première séance</span></p><p class="entry-rank">Silver 2 · 11 pts</p>',
    );
    expect(page.indexOf("mer. 4 mars")).toBeLessThan(
      page.indexOf("lun. 2 mars"),
    );
  });

  it("moves between months in place and keeps within the sessions", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    importSets(
      h.db,
      parseWorkoutFile(
        "earlier.csv",
        "date,exercise,set,load_kg,reps,rir,duration_s,warmup\n2026-01-15,Bench press,1,60,8,2,,\n",
      ),
    );
    const march = await (await h.get("/sessions", cookie)).text();
    expect(march).toContain(
      '<a class="month-link" href="/sessions?month=2026-02" data-swap="" aria-label="Mois précédent">‹</a><h2 id="calendar-title">Mars 2026</h2><span class="month-link" aria-hidden="true">›</span>',
    );
    const february = await (
      await h.get("/sessions?month=2026-02", cookie)
    ).text();
    // The swap script changes the month without reloading the page.
    expect(march).toContain(
      '<script type="module" src="/static/swap.js"></script></main>',
    );
    expect(february).toContain("Février 2026");
    expect(february).toContain('<p class="hint">Aucune séance ce mois-ci.</p>');
    // Before the first session, the first month; the file gave no time.
    const january = await (
      await h.get("/sessions?month=2025-06", cookie)
    ).text();
    expect(january).toContain(
      '<span class="month-link" aria-hidden="true">‹</span><h2 id="calendar-title">Janvier 2026</h2>',
    );
    expect(january).toContain(
      '<a class="entry-date" href="/sessions/2026-01-15">jeu. 15 janv.</a>',
    );
  });

  it("opens each session day on a page of its own, its workouts apart", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    importSets(
      h.db,
      parseWorkoutFile(
        "evening.csv",
        "date,exercise,set,load_kg,reps,rir,duration_s,warmup\n2026-03-04 18:30,Bench press,1,70,5,1,,\n",
      ),
    );
    const list = await (await h.get("/sessions", cookie)).text();
    expect(list).toContain(
      '<a class="cal-link" href="/sessions/2026-03-04"><span class="cal-num">4</span>',
    );
    expect(list).toContain(
      '<a class="entry-date" href="/sessions/2026-03-04">mer. 4 mars<span class="entry-time"> · 2 séances · 07:30 et 18:30</span></a>',
    );

    const response = await h.get("/sessions/2026-03-04", cookie);
    expect(response.status).toBe(200);
    const page = (await response.text()).replace(/<svg.*?<\/svg>/gs, "");
    expect(page).toContain("<title>Mercredi 4 mars 2026 · Liftrank</title>");
    expect(page).toContain(
      '<a class="back" href="/sessions?month=2026-03" title="Retour aux séances" data-back="">',
    );
    expect(page).toContain(
      '<p class="eyebrow">2 séances · 07:30 et 18:30</p></div><h1>Mercredi 4 mars 2026</h1>',
    );
    expect(page).toContain(
      '<p class="entry-rank"><span>Gold 1 · 70 pts</span><span class="entry-change up">Rang supérieur · +259 pts</span></p><p class="entry-count">3 exercices · 4 séries · 1 record</p>',
    );
    // Each muscle worked, with an id the Progress charts link to.
    expect(page).toContain(
      '<li id="muscle-chest" style="--rank:#a9b1ba;--glow-l:61;--glow-d:26"><strong>Chest</strong><span>Silver 2 · 51 pts</span><span class="entry-change up">+40 pts</span></li>',
    );
    // Exercises under their workout, with their share, session rank, record and sets.
    expect(page).toContain(
      '<h3>Séance de 07:30</h3><ol class="sessions"><li style="--rank:#a9b1ba;--glow-l:61;--glow-d:26"><div class="session-head"><a class="day-exercise" href="/exercise/Plank">Plank</a><span class="muted">nouveau</span><span class="day-shares"><span class="delta up">+3 pts général</span></span></div>',
    );
    expect(withoutBoxes(page)).toContain(
      '<h3>Séance de 18:30</h3><ol class="sessions"><li style="--rank:#d4a017;--glow-l:43;--glow-d:26"><div class="session-head"><a class="day-exercise" href="/exercise/Bench%20press">Bench press</a><span class="day-shares"><span class="delta up">+14 pts général</span> · <span class="delta up">+40 pts muscle</span></span></div><p class="session-rank"><span>Gold 2 · 50 pts</span></p><p class="day-record">Record : 84 kg (avant 80 kg)</p><ul class="set-list"><li class="best">70 kg × 5 · RIR 1',
    );
    expect(page).toContain("(30 kg saisi)");
  });

  it("answers 404 for a day without sets or an address that is not a date", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    for (const path of ["/sessions/2026-03-05", "/sessions/4-mars"]) {
      expect((await h.get(path, cookie)).status).toBe(404);
    }
  });

  it("asks for the reference files first", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    const page = await (await h.get("/sessions", cookie)).text();
    expect(page).not.toContain("calendar-title");
  });
});

describe("ranking marks on the pages", () => {
  const seed = (h: Harness) => {
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    importSets(h.db, readHevyExportFile(`${EXAMPLES_DIR}/hevy-workouts.csv`));
  };

  it("shows a muscle taken out with the padlock and the rank it would have", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    saveMarks(h.db, [{ kind: "muscle", name: "Chest", counted: false }]);
    const page = await (await h.get("/", cookie)).text();
    expect(page).toMatch(
      /<details class="card retired"><summary><svg[^>]*class="plate locked"/,
    );
    expect(page).toMatch(
      /<h3>Chest<\/h3><p class="card-rank">Non classé<\/p><p class="card-pts">[A-Za-z]+ \d( · \d+ pts)? si compté<\/p><p class="card-why">Retiré à la main<\/p>/,
    );
    expect(page).toContain("Retiré avec le muscle Chest");
    expect(page).toMatch(
      /<a href="\/exercise\/Bench%20press">Bench press<\/a> \(Chest\)\s*: retiré du classement/,
    );
  });

  it("marks a workout taken out on its day page and its sets as dimmed", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    saveMarks(h.db, [
      { kind: "workout", name: "2026-03-02T18:00", counted: false },
    ]);
    const page = await (await h.get("/sessions/2026-03-02", cookie)).text();
    expect(page).toContain(
      'Séance de 18:00<span class="muted"> · Non classée</span>',
    );
    expect(page).toContain('<p class="mark-label">Retirée du classement</p>');
    expect(withoutBoxes(page)).toContain(
      '<li class="off">60 kg × 8 · RIR 2</li>',
    );
    expect(page.replaceAll(lock(22), "[lock]")).toMatch(
      /<p class="session-rank unranked">\[lock\]Non classé · [A-Za-z]+ \d · \d+ pts si compté<\/p>/,
    );
    // The day has no rank left, so its plate is the padlock.
    expect(page).toContain(`<div class="entry-plate">${lock(64)}</div>`);
  });

  it("gives the padlock to an unranked day in the sessions list", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    saveMarks(h.db, [
      { kind: "workout", name: "2026-03-02T18:00", counted: false },
    ]);
    const page = await (await h.get("/sessions?month=2026-03", cookie)).text();
    expect(page).toContain(`<div class="entry-plate">${lock(44)}</div>`);
  });

  it("shows an exercise taken out as unranked on its page, with the reason", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    saveMarks(h.db, [
      { kind: "exercise", name: "Bench press", counted: false },
    ]);
    const page = await (await h.get("/exercise/Bench%20press", cookie)).text();
    expect(page).toContain('<p class="panel-rank">Non classé</p>');
    expect(page).toMatch(
      /<p class="stronger">[A-Za-z]+ \d · \d+ pts si compté<\/p><p class="stronger">Retiré à la main<\/p>/,
    );
  });

  it("ranks a set put back under its workout taken out", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const [bench] = loadRankingViews(h.db).sets.filter(
      (s) => s.set.exercise === "Bench press" && !s.set.warmup,
    );
    if (bench === undefined) throw new Error("fixture");
    saveMarks(h.db, [
      { kind: "workout", name: "2026-03-02T18:00", counted: false },
      { kind: "set", id: bench.id, counted: true },
    ]);
    const page = await (await h.get("/sessions/2026-03-02", cookie)).text();
    expect(withoutBoxes(page)).toContain(
      '<li class="best">60 kg × 8 · RIR 2<small> · Remise à la main</small>',
    );
  });
});

describe("changing ranking marks", () => {
  const seed = (h: Harness) => {
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    importSets(h.db, readHevyExportFile(`${EXAMPLES_DIR}/hevy-workouts.csv`));
  };

  it("shows what a change would do before saving it", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const response = await h.form(
      "/marks",
      {
        kind: "exercise",
        name: "Bench press",
        to: "out",
        back: "/exercise/Bench%20press",
      },
      { cookie },
    );
    expect(response.status).toBe(200);
    const page = await response.text();
    expect(page).toContain("<h1>Confirmer le changement</h1>");
    expect(page).toContain("Exercice Bench press : retiré du classement");
    expect(page).toContain("Bench press : 2 séries (02/03/2026)");
    expect(page).toContain('<input type="hidden" name="confirm" value="1"/>');
    expect(page).toContain(
      '<a class="button quiet" href="/exercise/Bench%20press">Annuler</a>',
    );
    expect(loadRankingViews(h.db).marks.exercises.size).toBe(0);
  });

  it("saves the change once confirmed and goes back to the page", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const response = await h.form(
      "/marks",
      {
        kind: "muscle",
        name: "Chest",
        to: "out",
        back: "/settings",
        confirm: "1",
      },
      { cookie },
    );
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/settings");
    expect(loadRankingViews(h.db).marks.muscles).toEqual(new Set(["Chest"]));
  });

  it("goes back to the ranking from an address of another site", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const response = await h.form(
      "/marks",
      { back: "//example.com/", confirm: "1" },
      { cookie },
    );
    expect(response.headers.get("location")).toBe("/");
  });

  it("offers switches on the day page only in edit mode", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const plain = await (await h.get("/sessions/2026-03-02", cookie)).text();
    expect(plain).toContain(
      '<a class="button quiet" href="/sessions/2026-03-02?edit=1" data-swap="">Modifier le classement</a>',
    );
    expect(plain).not.toContain('name="set-on"');
    const page = await (
      await h.get("/sessions/2026-03-02?edit=1", cookie)
    ).text();
    expect(page).toContain(
      '<form method="post" action="/marks" data-marks="" class="day-edit">',
    );
    expect(page).toContain(
      '<input type="checkbox" name="workout-on" value="2026-03-02T18:00" checked=""/>Compter cette séance',
    );
    // Two working sets of Bench press and one of Push-up; the warm-up and the
    // exercise nobody mapped get no switch.
    expect(page.match(/name="set-on"/g)).toHaveLength(3);
    expect(page).toContain('<script type="module" src="/static/marks.js">');
  });

  it("takes a workout out from the day page form", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const ids = loadRankingViews(h.db)
      .sets.filter(
        (s) =>
          s.startedAt === "2026-03-02T18:00" &&
          !s.set.warmup &&
          s.set.exercise !== "Lat Pulldown (Cable)",
      )
      .map((s) => String(s.id));
    const body = new URLSearchParams({
      back: "/sessions/2026-03-02",
      workout: "2026-03-02T18:00",
      confirm: "1",
    });
    // Without the script, the sets stay checked as shown: they follow the workout.
    for (const id of ids) {
      body.append("set", `${id}:1`);
      body.append("set-on", id);
    }
    const response = await h.app.request(
      `${ORIGIN}/marks`,
      {
        method: "POST",
        headers: {
          cookie,
          origin: ORIGIN,
          "content-type": "application/x-www-form-urlencoded",
          ...FRENCH,
        },
        body: body.toString(),
      },
      CONNECTION,
    );
    expect(response.headers.get("location")).toBe("/sessions/2026-03-02");
    const views = loadRankingViews(h.db);
    expect(views.marks.workouts).toEqual(new Set(["2026-03-02T18:00"]));
    expect(views.sets.every((s) => s.own === null)).toBe(true);
  });

  it("offers to take an exercise out on its page, then to put it back", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const button = (to: string, text: string) =>
      `<button type="submit" class="button quiet" name="to" value="${to}">${text}</button>`;
    const before = await (
      await h.get("/exercise/Bench%20press", cookie)
    ).text();
    expect(before).toContain(button("out", "Retirer du classement"));
    saveMarks(h.db, [
      { kind: "exercise", name: "Bench press", counted: false },
    ]);
    const after = await (await h.get("/exercise/Bench%20press", cookie)).text();
    expect(after).toContain(button("follow", "Remettre dans le classement"));
    // Under its muscle taken out, putting it back is a mark of its own.
    saveMarks(h.db, [
      { kind: "exercise", name: "Bench press", counted: null },
      { kind: "muscle", name: "Chest", counted: false },
    ]);
    const under = await (await h.get("/exercise/Bench%20press", cookie)).text();
    expect(under).toContain(button("back", "Remettre dans le classement"));
  });

  it("offers no button on an exercise that can never be ranked", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const page = await (await h.get("/exercise/Running", cookie)).text();
    expect(page).not.toContain('class="mark-form"');
  });

  it("offers switches on the exercise page sessions only in edit mode", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const plain = await (await h.get("/exercise/Bench%20press", cookie)).text();
    expect(plain).toContain(
      '<a class="button quiet" href="/exercise/Bench%20press?edit=1" data-swap="" data-keep-chart="">Modifier le classement</a>',
    );
    expect(plain).not.toContain('name="set-on"');
    expect(plain).toContain('<script type="module" src="/static/swap.js">');
    const page = await (
      await h.get("/exercise/Bench%20press?edit=1", cookie)
    ).text();
    expect(page).toContain(
      '<input type="hidden" name="back" value="/exercise/Bench%20press" data-keep-chart=""/>',
    );
    expect(page).toContain(
      "Décochez une série pour la retirer du classement, cochez-la pour l&#39;y remettre.",
    );
    // Two working sets; the warm-up gets no switch, and no workout has one.
    expect(page.match(/name="set-on"/g)).toHaveLength(2);
    expect(page).not.toContain('name="workout-on"');
    expect(page).toContain(
      '<a class="button quiet" href="/exercise/Bench%20press" data-swap="" data-keep-chart="">Annuler</a>',
    );
    expect(page).not.toContain("?edit=1");
  });

  it("keeps the chart choice in the addresses of the edit mode", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const plain = await (
      await h.get("/exercise/Bench%20press?chart=performance", cookie)
    ).text();
    expect(plain).toContain(
      'href="/exercise/Bench%20press?edit=1&amp;chart=performance"',
    );
    const page = await (
      await h.get("/exercise/Bench%20press?edit=1&chart=performance", cookie)
    ).text();
    expect(page).toContain(
      'name="back" value="/exercise/Bench%20press?chart=performance"',
    );
  });

  it("offers no edit mode on an exercise without a set to switch", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const page = await (await h.get("/exercise/Running?edit=1", cookie)).text();
    expect(page).not.toContain("Modifier le classement");
    expect(page).not.toContain('name="set-on"');
  });

  it("takes a set out from the exercise page form", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const [kept, out] = loadRankingViews(h.db)
      .sets.filter((s) => s.set.exercise === "Bench press" && !s.set.warmup)
      .map((s) => String(s.id));
    if (kept === undefined || out === undefined) throw new Error("no sets");
    const body = new URLSearchParams({
      back: "/exercise/Bench%20press",
      confirm: "1",
    });
    body.append("set", `${kept}:1`);
    body.append("set-on", kept);
    body.append("set", `${out}:1`);
    const response = await h.app.request(
      `${ORIGIN}/marks`,
      {
        method: "POST",
        headers: {
          cookie,
          origin: ORIGIN,
          "content-type": "application/x-www-form-urlencoded",
          ...FRENCH,
        },
        body: body.toString(),
      },
      CONNECTION,
    );
    expect(response.headers.get("location")).toBe("/exercise/Bench%20press");
    const views = loadRankingViews(h.db);
    expect(
      views.sets.flatMap((s) =>
        s.own === null ? [] : [[String(s.id), s.own]],
      ),
    ).toEqual([[out, false]]);
  });

  it("lists a switch per muscle that can be ranked in the settings", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    saveMarks(h.db, [{ kind: "muscle", name: "Chest", counted: false }]);
    const page = await (await h.get("/settings", cookie)).text();
    expect(page).toContain('<section id="ranking-card" class="form-card">');
    const muscles = [...page.matchAll(/name="name" value="([^"]+)"/g)].map(
      (m) => m[1],
    );
    // Cardio and Back hold no exercise the ranking can rank.
    expect(muscles).toEqual(["Abs", "Biceps", "Chest"]);
    expect(page).toContain(
      '<button type="submit" class="toggle" name="to" value="follow" role="switch" aria-checked="false" aria-label="Compter le muscle Chest"></button>',
    );
    expect(page).toContain(
      '<button type="submit" class="toggle" name="to" value="out" role="switch" aria-checked="true" aria-label="Compter le muscle Abs"></button>',
    );
  });

  it("lists after an import the marked sets whose values changed", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const bench = loadRankingViews(h.db).sets.find(
      (s) => s.set.exercise === "Bench press" && !s.set.warmup,
    );
    if (bench === undefined) throw new Error("fixture");
    saveMarks(h.db, [{ kind: "set", id: bench.id, counted: false }]);
    const csv = readFileSync(
      join(EXAMPLES_DIR, "hevy-workouts.csv"),
      "utf8",
    ).replace('1,"normal",60,8', '1,"normal",62.5,8');
    const page = await (
      await h.upload(
        "/data/workouts",
        "file",
        [new File([csv], "hevy-workouts.csv")],
        { cookie },
      )
    ).text();
    expect(page).toContain(
      '<li><a href="/sessions/2026-03-02">Bench Press (Barbell), 02/03/2026 à 18:00 : reste non classée, passée de 60 kg × 8 à 62,5 kg × 8</a></li>',
    );
  });

  it("says when nothing would change", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const page = await (
      await h.form(
        "/marks",
        { kind: "muscle", name: "Chest", to: "follow", back: "/settings" },
        { cookie },
      )
    ).text();
    expect(page).toContain("Rien ne change : tout est déjà dans cet état.");
    expect(page).not.toContain("Confirmer</button>");
  });
});

describe("the logged-in devices", () => {
  const FIREFOX =
    "Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0";
  const loginFrom = async (h: Harness, userAgent: string) =>
    cookieOf(
      await h.form(
        "/login",
        { username: "Enoal", password: PASSWORD },
        { "user-agent": userAgent },
      ),
    );

  it("records the browser at login and the last use of each request", async () => {
    const h = setup();
    await createAccount(h);
    const cookie = await loginFrom(h, FIREFOX);
    const row = () =>
      h.db
        .select()
        .from(session)
        .all()
        .find((s) => s.userAgent === FIREFOX);
    expect(row()?.lastSeenAt).toBe("2026-11-04T10:00:00Z");
    h.wait(3600);
    expect((await h.get("/", cookie)).status).toBe(200);
    expect(row()?.lastSeenAt).toBe("2026-11-04T11:00:00Z");
  });

  it("fills a login made before the update on its next request", async () => {
    const h = setup();
    await createAccount(h);
    const cookie = await loginFrom(h, FIREFOX);
    h.db.update(session).set({ userAgent: null, lastSeenAt: null }).run();
    h.wait(120);
    await h.get("/", cookie, { "user-agent": FIREFOX });
    expect(h.db.select().from(session).all()).toContainEqual(
      expect.objectContaining({
        userAgent: FIREFOX,
        lastSeenAt: "2026-11-04T10:02:00Z",
      }),
    );
  });

  const CHROME_OS =
    "Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
  const SCRIPT = "LiftrankSync/1.0 (custom build; batch upload of workouts)";
  const idOf = (h: Harness, userAgent: string) =>
    h.db
      .select()
      .from(session)
      .all()
      .find((row) => row.userAgent === userAgent)?.id ?? "";
  // Creating the account logs its browser in too; these tests start without it.
  const freshAccount = async (h: Harness) => {
    await createAccount(h);
    h.db.delete(session).run();
  };
  const card = (page: string) =>
    page.slice(
      page.indexOf('<section id="devices-card"'),
      page.indexOf("</section>", page.indexOf('<section id="devices-card"')),
    );

  it("lists this device first, then the others by last use", async () => {
    const h = setup();
    await freshAccount(h);
    await loginFrom(h, CHROME_OS);
    h.wait(60);
    await loginFrom(h, SCRIPT);
    h.wait(3600);
    const cookie = await loginFrom(h, FIREFOX);
    const page = await (await h.get("/settings", cookie)).text();
    // Beside the account card, in the "Account" group.
    expect(page).toContain(
      '</form></details></div></div></section><section id="devices-card" class="form-card">',
    );
    const devices = card(page);
    expect(devices).toContain("<h3>Appareils connectés</h3>");
    const order = [
      "Firefox · Android",
      "LiftrankSync/1.0 (custom build; batch up…",
      "Chrome · système inconnu",
    ].map((name) => devices.indexOf(name));
    expect(order.every((at) => at >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(devices).toContain(
      '<span>Firefox · Android</span><span class="device-here">Cet appareil</span>',
    );
    expect(devices).toContain(
      html("Connecté le 04/11 · expire le 11/11 · actif à l'instant"),
    );
    expect(devices).toContain(
      "Connecté le 04/11 · expire le 11/11 · actif il y a 1 h",
    );
    // One logout form per other device, none for this one.
    expect(
      devices.match(/action="\/settings\/devices\/logout#devices-card"/g),
    ).toHaveLength(2);
    expect(devices).not.toContain(`value="${idOf(h, FIREFOX)}"`);
    expect(devices).toContain(
      `<input type="hidden" name="id" value="${idOf(h, CHROME_OS)}"/><button type="submit" class="quiet">Déconnecter<span class="visually-hidden"> Chrome · système inconnu</span></button>`,
    );
    expect(devices).toContain(
      '<form method="post" action="/settings/devices/logout-others#devices-card" data-swap=""><button type="submit">Déconnecter les autres appareils</button></form>',
    );
  });

  it("shows the browser's own text where the name leaves part of it unread", async () => {
    const h = setup();
    await freshAccount(h);
    // A minute apart, so the order and the box ids are known.
    await loginFrom(h, CHROME_OS);
    h.wait(60);
    await loginFrom(h, SCRIPT);
    h.wait(60);
    const cookie = await loginFrom(h, FIREFOX);
    const devices = card(await (await h.get("/settings", cookie)).text());
    expect(devices).toContain(
      `<button type="button" class="device-label" aria-describedby="device-tip-2" title="${CHROME_OS}">Chrome · système inconnu</button><span class="tip device-tip" id="device-tip-2" role="tooltip" hidden=""><span class="tip-date">Envoyé par le navigateur</span><span class="device-raw">${CHROME_OS}</span></span>`,
    );
    expect(devices).toContain(
      `title="${SCRIPT}">LiftrankSync/1.0 (custom build; batch up…</button>`,
    );
    // A name read in full has no box.
    expect(devices).not.toContain('title="Mozilla/5.0 (Android');
  });

  it("names a login made before the update until its next request", async () => {
    const h = setup();
    await freshAccount(h);
    await loginFrom(h, CHROME_OS);
    h.db.update(session).set({ userAgent: null, lastSeenAt: null }).run();
    const cookie = await loginFrom(h, FIREFOX);
    const devices = card(await (await h.get("/settings", cookie)).text());
    expect(devices).toContain(
      '<span>Navigateur non enregistré</span></p><p class="device-meta">Connecté le 04/11 · expire le 11/11 · aucune activité depuis la mise à jour</p>',
    );
  });

  it("says when no other device is logged in", async () => {
    const h = setup();
    await freshAccount(h);
    const cookie = await loginFrom(h, FIREFOX);
    const devices = card(await (await h.get("/settings", cookie)).text());
    expect(devices).toContain(
      '<p class="hint devices-none">Aucun autre appareil connecté.</p>',
    );
    expect(devices).not.toContain("logout-others");
    expect(devices).not.toContain('name="id"');
  });

  it("logs one device out without a password", async () => {
    const h = setup();
    await freshAccount(h);
    const other = await loginFrom(h, CHROME_OS);
    const kept = await loginFrom(h, SCRIPT);
    const cookie = await loginFrom(h, FIREFOX);
    const response = await h.form(
      "/settings/devices/logout",
      { id: idOf(h, CHROME_OS) },
      { cookie },
    );
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(
      "/settings?devices=logged-out",
    );
    expect((await h.get("/", other)).headers.get("location")).toBe("/login");
    expect((await h.get("/", kept)).status).toBe(200);
    const page = await (
      await h.get("/settings?devices=logged-out", cookie)
    ).text();
    expect(card(page)).toContain(
      '<p class="notice" role="status">Appareil déconnecté.</p>',
    );
    expect(
      h.lines.filter((l) => l.includes(" account_device_logged_out ")),
    ).toHaveLength(1);
  });

  it("says when the device was already logged out", async () => {
    const h = setup();
    await freshAccount(h);
    const cookie = await loginFrom(h, FIREFOX);
    const response = await h.form(
      "/settings/devices/logout",
      { id: "0".repeat(64) },
      { cookie },
    );
    expect(response.headers.get("location")).toBe("/settings?devices=gone");
    const page = await (await h.get("/settings?devices=gone", cookie)).text();
    expect(card(page)).toContain("Cet appareil était déjà déconnecté.");
    expect(h.lines.some((l) => l.includes("account_device_logged_out"))).toBe(
      false,
    );
  });

  it("logs this device out when a form names it", async () => {
    const h = setup();
    await freshAccount(h);
    const cookie = await loginFrom(h, FIREFOX);
    const response = await h.form(
      "/settings/devices/logout",
      { id: idOf(h, FIREFOX) },
      { cookie },
    );
    expect(response.headers.get("location")).toBe("/login");
    expect((await h.get("/", cookie)).headers.get("location")).toBe("/login");
  });

  it("logs every other device out and keeps this one", async () => {
    const h = setup();
    await freshAccount(h);
    const others = [await loginFrom(h, CHROME_OS), await loginFrom(h, SCRIPT)];
    const cookie = await loginFrom(h, FIREFOX);
    const response = await h.form(
      "/settings/devices/logout-others",
      {},
      { cookie },
    );
    expect(response.headers.get("location")).toBe(
      "/settings?devices=logged-out-others",
    );
    for (const other of others) {
      expect((await h.get("/", other)).headers.get("location")).toBe("/login");
    }
    const page = await (
      await h.get("/settings?devices=logged-out-others", cookie)
    ).text();
    expect(card(page)).toContain("Les autres appareils sont déconnectés.");
    expect(card(page)).toContain("Aucun autre appareil connecté.");
    expect(
      h.lines.filter((l) => l.includes(" account_other_devices_logged_out ")),
    ).toHaveLength(1);
  });

  it("needs a login for both buttons", async () => {
    const h = setup();
    await freshAccount(h);
    const kept = await loginFrom(h, FIREFOX);
    for (const path of [
      "/settings/devices/logout",
      "/settings/devices/logout-others",
    ]) {
      const response = await h.form(path, { id: idOf(h, FIREFOX) });
      expect(response.headers.get("location")).toBe("/login");
    }
    expect((await h.get("/", kept)).status).toBe(200);
  });

  it("writes the card in English", async () => {
    const h = setup();
    await freshAccount(h);
    await loginFrom(h, CHROME_OS);
    const cookie = await loginFrom(h, FIREFOX);
    const page = await (
      await h.get("/settings", cookie, { "accept-language": "en" })
    ).text();
    const devices = card(page);
    expect(devices).toContain("<h3>Logged-in devices</h3>");
    expect(devices).toContain("Chrome · unknown system");
    expect(devices).toContain("This device");
    expect(devices).toContain(
      "Logged in on 04/11 · expires on 11/11 · active just now",
    );
    expect(devices).toContain("Log out the other devices");
  });
});

describe("editing exercises by hand", () => {
  const exerciseFields = (fields: Record<string, string>) => ({
    original: "",
    name: "",
    muscle: "",
    newMuscle: "",
    standard: "",
    measure: "1rm",
    mapping: "exact",
    intent: "save",
    ...fields,
  });
  const bench = exerciseFields({
    original: "Bench press",
    name: "Bench press",
    muscle: "Chest",
    standard: "bench-press",
  });
  const liftrankSets = () =>
    new File(
      [readFileSync(join(EXAMPLES_DIR, "liftrank-workouts.csv"), "utf8")],
      "liftrank-workouts.csv",
    );

  it("opens the list in alphabetical order from Edit", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    expect(await (await h.get("/data", cookie)).text()).toContain(
      'href="/data/exercises"',
    );
    const list = await (await h.get("/data/exercises", cookie)).text();
    const order = [
      "Assisted pull-up",
      "Barbell curl",
      "Bench press",
      "Running",
    ];
    const places = order.map((name) => list.indexOf(`<strong>${name}`));
    expect(places.every((p) => p > 0)).toBe(true);
    expect([...places].sort((a, b) => a - b)).toEqual(places);
    expect(list).toContain("Chest · 1RM · bench-press");
    expect(list).toContain('href="/data/exercises/edit?name=Bench%20press"');
  });

  it("adds an exercise with a new muscle, noted so the next file merges", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    const added = await h.form(
      "/data/exercises",
      exerciseFields({ name: " Squat ", muscle: "+", newMuscle: "Quads" }),
      { cookie },
    );
    expect(added.status).toBe(303);
    expect(added.headers.get("location")).toBe("/data/exercises?saved=Squat");
    const saved = loadReferenceParts(h.db).exercises;
    expect([...(saved?.keys() ?? [])].at(-1)).toBe("Squat");
    expect(saved?.get("Squat")).toEqual({
      name: "Squat",
      muscle: "Quads",
      standard: "",
      measure: "1rm",
      mapping: "exact",
    });
    expect(loadReferenceNotes(h.db)).toEqual([
      {
        file: FILES.exercises,
        rowKey: "Squat",
        rowKey2: "",
        field: "",
        kind: "added",
        original: null,
      },
    ]);
    expect(
      await (await h.get("/data/exercises?saved=Squat", cookie)).text(),
    ).toContain("Squat enregistré.");

    const sent = new File(
      [readFileSync(join(EXAMPLES_DIR, "exercises.csv"), "utf8")],
      "exercises.csv",
    );
    const merge = await (
      await h.upload("/data/reference", "files", [sent], { cookie })
    ).text();
    expect(merge).toContain('id="import-merge"');
    expect(merge).toContain("Squat");
  });

  it("notes a changed cell and drops the note once set back", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    await h.form(
      "/data/exercises",
      { ...bench, muscle: "+", newMuscle: "Pecs" },
      {
        cookie,
      },
    );
    expect(loadReferenceNotes(h.db)).toEqual([
      {
        file: FILES.exercises,
        rowKey: "Bench press",
        rowKey2: "",
        field: "muscle",
        kind: "changed",
        original: "Chest",
      },
    ]);
    // A check with nothing to confirm answers 204 and saves nothing.
    const checked = await h.form(
      "/data/exercises",
      { ...bench, check: "1" },
      { cookie },
    );
    expect(checked.status).toBe(204);
    expect(loadReferenceNotes(h.db)).toHaveLength(1);
    await h.form("/data/exercises", bench, { cookie });
    expect(loadReferenceNotes(h.db)).toEqual([]);
    expect(loadReferenceParts(h.db).exercises?.get("Bench press")?.muscle).toBe(
      "Chest",
    );
  });

  it("sends the form back with the problem of a field", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    const taken = await h.form(
      "/data/exercises",
      { ...bench, name: "Plank" },
      { cookie },
    );
    expect(taken.status).toBe(400);
    const html = await taken.text();
    expect(html).toContain("Un exercice s&#39;appelle déjà Plank.");
    expect(html).toMatch(/id="exercise-name"[^>]*aria-invalid="true"/);
    expect(loadReferenceParts(h.db).exercises?.has("Bench press")).toBe(true);
  });

  it("asks before a rename, then carries it to every user", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    await h.upload("/data/workouts", "file", [liftrankSets()], { cookie });
    h.db
      .insert(rankingMarks)
      .values({ kind: "exercise", name: "Bench press", counted: false })
      .run();
    const renamed = { ...bench, name: "Développé couché" };

    const asked = await h.form("/data/exercises", renamed, { cookie });
    expect(asked.status).toBe(200);
    const html = await asked.text();
    expect(html).toContain("Renommer l&#39;exercice");
    expect(html).toContain(
      "Noms d&#39;exercices : hevy · Bench Press (Barbell)",
    );
    expect(html).toContain("Une marque du classement");
    expect(html).toContain(
      "Nouveau nom d&#39;exercice liftrank · Bench press → Développé couché",
    );
    expect(loadReferenceParts(h.db).exercises?.has("Bench press")).toBe(true);

    // The form's script asks first: the same page for its window, nothing saved.
    const form = await (
      await h.get("/data/exercises/edit?name=Bench%20press", cookie)
    ).text();
    expect(form).toContain("data-edit-check");
    expect(form).toContain('<script type="module" src="/static/edit.js">');
    const checked = await h.form(
      "/data/exercises",
      { ...renamed, check: "1" },
      { cookie },
    );
    expect(checked.status).toBe(200);
    expect(await checked.text()).toContain('class="edit-confirm"');
    expect(loadReferenceParts(h.db).exercises?.has("Bench press")).toBe(true);

    const done = await h.form(
      "/data/exercises",
      { ...renamed, confirm: "1" },
      { cookie },
    );
    expect(done.status).toBe(303);
    const parts = loadReferenceParts(h.db);
    expect(parts.exercises?.has("Bench press")).toBe(false);
    expect([...(parts.exercises?.keys() ?? [])][0]).toBe("Développé couché");
    expect(parts.exerciseNames).toContainEqual({
      source: "hevy",
      name: "Bench Press (Barbell)",
      exercise: "Développé couché",
    });
    expect(parts.exerciseNames?.at(-1)).toEqual({
      source: "liftrank",
      name: "Bench press",
      exercise: "Développé couché",
    });
    expect(h.db.select().from(rankingMarks).all()).toEqual([
      { kind: "exercise", name: "Développé couché", counted: false },
    ]);
    // Every set still reaches the exercise, and the mark still takes it out.
    const views = loadRankingViews(h.db);
    const names = new Set(views.all.sets.map((s) => s.exercise));
    expect(names.has("Développé couché")).toBe(true);
    expect(names.has("Bench press")).toBe(false);
    expect(
      views.counted.sets.some((s) => s.exercise === "Développé couché"),
    ).toBe(false);
  });

  it("refuses to delete an exercise in use and asks before deleting one that is not", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    const refused = await h.form(
      "/data/exercises",
      { ...bench, intent: "delete" },
      { cookie },
    );
    expect(refused.status).toBe(409);
    expect(await refused.text()).toContain("Cet exercice est utilisé");
    expect(loadReferenceParts(h.db).exercises?.has("Bench press")).toBe(true);

    const running = exerciseFields({
      original: "Running",
      name: "Running",
      intent: "delete",
    });
    const asked = await h.form("/data/exercises", running, { cookie });
    expect(asked.status).toBe(200);
    const html = await asked.text();
    expect(html).toContain("Supprimer l&#39;exercice");
    expect(html).toContain("Running sera supprimé. Rien ne l&#39;utilise.");
    expect(html).toContain('class="edit-confirm"');
    const checked = await h.form(
      "/data/exercises",
      { ...running, confirm: "1", check: "1" },
      { cookie },
    );
    expect(checked.status).toBe(204);
    expect(loadReferenceParts(h.db).exercises?.has("Running")).toBe(true);

    const deleted = await h.form(
      "/data/exercises",
      { ...running, confirm: "1" },
      { cookie },
    );
    expect(deleted.status).toBe(303);
    expect(loadReferenceParts(h.db).exercises?.has("Running")).toBe(false);
    expect(loadReferenceNotes(h.db)).toContainEqual({
      file: FILES.exercises,
      rowKey: "Running",
      rowKey2: "",
      field: "muscle",
      kind: "deleted",
      original: "Cardio",
    });
  });
});

describe("editing exercise names by hand", () => {
  // Sets of the app's own CSV: two of a name the catalog does not know.
  const unknownSets = () =>
    new File(
      [
        "date,exercise,set,load_kg,reps,rir,duration_s,warmup\n2026-02-20,Hack squat,1,60,10,,,\n2026-02-20,Hack squat,2,70,8,,,\n",
      ],
      "liftrank-workouts.csv",
    );
  const nameFields = (fields: Record<string, string>) => ({
    originalSource: "",
    originalName: "",
    source: "hevy",
    newSource: "",
    name: "",
    exercise: "",
    intent: "save",
    ...fields,
  });

  it("lists names alphabetically under the unlinked ones, each with Link", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    expect(await (await h.get("/data", cookie)).text()).toContain(
      'href="/data/exercise-names"',
    );
    await h.upload("/data/workouts", "file", [unknownSets()], { cookie });
    const list = await (await h.get("/data/exercise-names", cookie)).text();
    const unlinked = list.indexOf("À associer");
    expect(unlinked).toBeGreaterThan(0);
    expect(list).toContain("liftrank · 2 séries");
    expect(list).toContain(
      'href="/data/exercise-names/new?source=liftrank&amp;name=Hack%20squat"',
    );
    const order = ["Barbell Curl", "Bench Press (Barbell)", "Plank", "Push Up"];
    const places = order.map((name) => list.indexOf(`<strong>${name}`));
    expect(places.every((p) => p > unlinked)).toBe(true);
    expect([...places].sort((a, b) => a - b)).toEqual(places);
    expect(list).toContain("hevy → Bench press");
  });

  it("gives an unknown name of the home page one Link button per source", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    importSets(h.db, readHevyExportFile(`${EXAMPLES_DIR}/hevy-workouts.csv`));
    const home = async () => (await h.get("/", cookie)).text();
    expect(await home()).toContain(
      'href="/data/exercise-names/new?source=hevy&amp;name=Lat%20Pulldown%20(Cable)">Associer</a>',
    );

    // The same name written by a second source.
    await h.upload(
      "/data/workouts",
      "file",
      [
        new File(
          [
            "date,exercise,set,load_kg,reps,rir,duration_s,warmup\n2026-03-05,Lat Pulldown (Cable),1,45,12,,,\n",
          ],
          "liftrank-workouts.csv",
        ),
      ],
      { cookie },
    );
    const page = await home();
    expect(page).toContain("Exercices inconnus (1)");
    expect(page).toContain(">Associer · hevy</a>");
    expect(page).toContain(
      'href="/data/exercise-names/new?source=liftrank&amp;name=Lat%20Pulldown%20(Cable)">Associer · liftrank</a>',
    );
  });

  it("links an unlinked name to the exercise picked by hand", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    await h.upload("/data/workouts", "file", [unknownSets()], { cookie });
    const form = await (
      await h.get(
        "/data/exercise-names/new?source=liftrank&name=Hack%20squat",
        cookie,
      )
    ).text();
    expect(form).toContain('<option value="liftrank" selected="">liftrank');
    expect(form).toContain('value="Hack squat"');
    expect(form).toContain('<option value="" selected="">—</option>');

    const fields = nameFields({ source: "liftrank", name: "Hack squat" });
    const none = await h.form("/data/exercise-names", fields, { cookie });
    expect(none.status).toBe(400);
    expect(await none.text()).toContain("Choisissez un exercice de la liste.");

    const saved = await h.form(
      "/data/exercise-names",
      { ...fields, exercise: "Bench press" },
      { cookie },
    );
    expect(saved.status).toBe(303);
    expect(saved.headers.get("location")).toBe(
      "/data/exercise-names?saved=liftrank%20%C2%B7%20Hack%20squat",
    );
    expect(loadReferenceParts(h.db).exerciseNames?.at(-1)).toEqual({
      source: "liftrank",
      name: "Hack squat",
      exercise: "Bench press",
    });
    expect(loadReferenceNotes(h.db)).toContainEqual({
      file: FILES.exerciseNames,
      rowKey: "liftrank",
      rowKey2: "Hack squat",
      field: "",
      kind: "added",
      original: null,
    });
    const list = await (
      await h.get("/data/exercise-names?saved=x", cookie)
    ).text();
    expect(list).not.toContain("À associer");
    const sets = loadRankingViews(h.db).all.sets.map((s) => s.exercise);
    expect(sets).not.toContain("Hack squat");
  });

  it("takes a new source from Other and refuses a name taken", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    const taken = await h.form(
      "/data/exercise-names",
      nameFields({ name: "Plank", exercise: "Push-up" }),
      { cookie },
    );
    expect(taken.status).toBe(400);
    expect(await taken.text()).toContain("hevy · Plank mène déjà à Plank.");

    const added = await h.form(
      "/data/exercise-names",
      nameFields({
        source: "+",
        newSource: " strong ",
        name: "Bench",
        exercise: "Bench press",
      }),
      { cookie },
    );
    expect(added.status).toBe(303);
    expect(loadReferenceParts(h.db).exerciseNames).toContainEqual({
      source: "strong",
      name: "Bench",
      exercise: "Bench press",
    });
  });

  it("asks before deleting a name, saying how many sets lose their exercise", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    await h.upload("/data/workouts", "file", [unknownSets()], { cookie });
    const row = nameFields({ source: "liftrank", name: "Hack squat" });
    await h.form(
      "/data/exercise-names",
      { ...row, exercise: "Bench press" },
      { cookie },
    );
    // "Used by" of the exercise links to the name.
    expect(
      await (
        await h.get("/data/exercises/edit?name=Bench%20press", cookie)
      ).text(),
    ).toContain(
      'href="/data/exercise-names/edit?source=liftrank&amp;name=Hack%20squat"',
    );
    const saved = { originalSource: "liftrank", originalName: "Hack squat" };
    const asked = await h.form(
      "/data/exercise-names",
      { ...saved, intent: "delete" },
      { cookie },
    );
    expect(asked.status).toBe(200);
    const html = await asked.text();
    expect(html).toContain("liftrank · Hack squat sera supprimé.");
    expect(html).toContain("2 séries sont écrites sous ce nom");
    const checked = await h.form(
      "/data/exercise-names",
      { ...saved, intent: "delete", confirm: "1", check: "1" },
      { cookie },
    );
    expect(checked.status).toBe(204);
    expect(loadReferenceParts(h.db).exerciseNames?.at(-1)?.name).toBe(
      "Hack squat",
    );
    const deleted = await h.form(
      "/data/exercise-names",
      { ...saved, intent: "delete", confirm: "1" },
      { cookie },
    );
    expect(deleted.status).toBe(303);
    expect(
      loadReferenceParts(h.db).exerciseNames?.some(
        (n) => n.name === "Hack squat",
      ),
    ).toBe(false);
    expect(
      await (await h.get("/data/exercise-names", cookie)).text(),
    ).toContain("À associer");
  });
});

describe("editing load rules by hand", () => {
  // The example rules, in file order:
  // 0 Barbell curl 2026-01-01 → 2026-03-31, add_empty_weight EZ bar
  // 1 Barbell curl 2026-04-01 →, as_entered
  // 2 Bench press 2025-12-01 → 2025-12-31, not_comparable "Machine not recorded"
  // 3 Assisted pull-up 2026-01-01 →, not_comparable "Assisted exercise"
  const rules = (h: { db: OpenDatabase["db"] }) =>
    loadReferenceParts(h.db).loadRules ?? [];
  const ruleFields = (fields: Record<string, string>) => ({
    at: "",
    key: "",
    exercise: "",
    from: "",
    until: "",
    entry: "as_entered",
    equipment: "",
    newEquipment: "",
    comment: "",
    after: "start",
    intent: "save",
    ...fields,
  });

  it("lists rules in file order and moves one with ↑", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    expect(await (await h.get("/data", cookie)).text()).toContain(
      'href="/data/load-rules"',
    );
    const list = await (await h.get("/data/load-rules", cookie)).text();
    const order = ["Barbell curl", "Barbell curl", "Bench press", "Assisted"];
    let place = 0;
    for (const name of order) {
      place = list.indexOf(`<strong>${name}`, place + 1);
      expect(place).toBeGreaterThan(0);
    }
    expect(list).toContain("Ajouter le poids à vide (EZ bar)");
    expect(list).toContain("Non comparable : Machine not recorded");

    const keys = ruleKeys(rules(h));
    const stale = await h.form(
      "/data/load-rules",
      { at: "2", key: keys[1] ?? "", intent: "up" },
      { cookie },
    );
    expect(stale.headers.get("location")).toBe("/data/load-rules?stale=1");
    expect(rules(h)[2]?.exercise).toBe("Bench press");

    const moved = await h.form(
      "/data/load-rules",
      { at: "2", key: keys[2] ?? "", intent: "up" },
      { cookie },
    );
    expect(moved.status).toBe(303);
    expect(moved.headers.get("location")).toBe("/data/load-rules");
    expect(rules(h).map((r) => r.exercise)).toEqual([
      "Barbell curl",
      "Bench press",
      "Barbell curl",
      "Assisted pull-up",
    ]);
    expect(
      loadReferenceNotes(h.db).some((n) => n.file === FILES.loadRules),
    ).toBe(true);
  });

  it("adds a rule after the one picked, the equipment counting only for its entry", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    const form = await (await h.get("/data/load-rules/new", cookie)).text();
    expect(form).toContain('<option value="" selected="">—</option>');
    const keys = ruleKeys(rules(h));
    // A new rule goes after the last one unless moved.
    expect(form).toContain(`<option value="${keys[3] ?? ""}" selected="">`);

    const fields = ruleFields({
      exercise: "Bench press",
      from: "2026-02-01",
      entry: "add_empty_weight",
      equipment: "+",
      newEquipment: " Smith machine ",
      comment: "dropped",
      after: keys[0] ?? "",
    });
    const backwards = await h.form(
      "/data/load-rules",
      { ...fields, until: "2026-01-31" },
      { cookie },
    );
    expect(backwards.status).toBe(400);
    expect(await backwards.text()).toContain(
      "La fin ne peut pas précéder le début.",
    );
    const noEquipment = await h.form(
      "/data/load-rules",
      { ...fields, newEquipment: "" },
      { cookie },
    );
    expect(noEquipment.status).toBe(400);

    const saved = await h.form("/data/load-rules", fields, { cookie });
    expect(saved.status).toBe(303);
    expect(saved.headers.get("location")).toBe(
      `/data/load-rules?saved=${encodeURIComponent("Bench press, depuis le 01/02/2026")}`,
    );
    expect(rules(h)[1]).toEqual({
      exercise: "Bench press",
      from: "2026-02-01",
      until: null,
      entry: { kind: "add_empty_weight", equipment: "Smith machine" },
    });
    expect(rules(h)).toHaveLength(5);
  });

  it("edits a rule in place and refuses an edit of a rule that moved", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    const keys = ruleKeys(rules(h));
    const form = await (
      await h.get("/data/load-rules/edit?at=2", cookie)
    ).text();
    expect(form).toContain("Bench press, du 01/12/2025 au 31/12/2025");
    expect(form).toContain(`<option value="${keys[1] ?? ""}" selected="">`);
    // A rule cannot follow itself.
    expect(form).not.toContain(`<option value="${keys[2] ?? ""}"`);

    const fields = ruleFields({
      at: "2",
      key: keys[2] ?? "",
      exercise: "Bench press",
      from: "2025-12-01",
      until: "2025-12-31",
      comment: "dropped",
      after: keys[1] ?? "",
    });
    const stale = await h.form(
      "/data/load-rules",
      { ...fields, key: keys[3] ?? "" },
      { cookie },
    );
    expect(stale.status).toBe(409);
    expect(await stale.text()).toContain("Cette règle a changé");

    const saved = await h.form("/data/load-rules", fields, { cookie });
    expect(saved.status).toBe(303);
    expect(rules(h)[2]).toEqual({
      exercise: "Bench press",
      from: "2025-12-01",
      until: "2025-12-31",
      entry: { kind: "as_entered" },
    });
    expect(rules(h)).toHaveLength(4);
  });

  it("asks before deleting a rule, linked from Used by", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    expect(
      await (
        await h.get("/data/exercises/edit?name=Bench%20press", cookie)
      ).text(),
    ).toContain('href="/data/load-rules/edit?at=2"');
    const keys = ruleKeys(rules(h));
    const rule = { at: "2", key: keys[2] ?? "", intent: "delete" };
    const asked = await h.form("/data/load-rules", rule, { cookie });
    expect(asked.status).toBe(200);
    const html = await asked.text();
    expect(html).toContain(
      "La règle Bench press, du 01/12/2025 au 31/12/2025 sera supprimée.",
    );
    expect(html).toContain("edit-confirm");

    const checked = await h.form(
      "/data/load-rules",
      { ...rule, confirm: "1", check: "1" },
      { cookie },
    );
    expect(checked.status).toBe(204);
    expect(rules(h)).toHaveLength(4);
    const deleted = await h.form(
      "/data/load-rules",
      { ...rule, confirm: "1" },
      { cookie },
    );
    expect(deleted.status).toBe(303);
    expect(rules(h).map((r) => r.exercise)).toEqual([
      "Barbell curl",
      "Barbell curl",
      "Assisted pull-up",
    ]);
  });
});

describe("editing empty weights by hand", () => {
  // The example weights: EZ bar 8 kg, used by load rule 0; Training bar 0 kg, unused.
  const weightFields = (fields: Record<string, string>) => ({
    original: "",
    equipment: "",
    weight: "",
    intent: "save",
    ...fields,
  });

  it("lists equipment alphabetically and adds one with a comma weight", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    expect(await (await h.get("/data", cookie)).text()).toContain(
      'href="/data/empty-weights"',
    );
    const list = await (await h.get("/data/empty-weights", cookie)).text();
    expect(list.indexOf("<strong>EZ bar")).toBeLessThan(
      list.indexOf("<strong>Training bar"),
    );
    expect(list).toContain("8 kg · 1 règle");

    const taken = await h.form(
      "/data/empty-weights",
      weightFields({ equipment: "EZ bar", weight: "9" }),
      { cookie },
    );
    expect(taken.status).toBe(400);
    expect(await taken.text()).toContain("équipement EZ bar existe déjà.");
    const bad = await h.form(
      "/data/empty-weights",
      weightFields({ equipment: "Trap bar", weight: "-2" }),
      { cookie },
    );
    expect(bad.status).toBe(400);

    const added = await h.form(
      "/data/empty-weights",
      weightFields({ equipment: " Trap bar ", weight: "22,5" }),
      { cookie },
    );
    expect(added.status).toBe(303);
    expect(added.headers.get("location")).toBe(
      "/data/empty-weights?saved=Trap%20bar",
    );
    expect(loadReferenceParts(h.db).emptyWeights?.get("Trap bar")).toBe(22.5);
    expect(
      await (
        await h.get("/data/empty-weights/edit?equipment=Trap%20bar", cookie)
      ).text(),
    ).toContain('value="22,5"');
  });

  it("carries a rename to the load rules after asking", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    const form = await (
      await h.get("/data/empty-weights/edit?equipment=EZ%20bar", cookie)
    ).text();
    expect(form).toContain('href="/data/load-rules/edit?at=0"');
    const fields = weightFields({
      original: "EZ bar",
      equipment: "Curl bar",
      weight: "8",
    });
    const asked = await h.form("/data/empty-weights", fields, { cookie });
    expect(asked.status).toBe(200);
    const html = await asked.text();
    expect(html).toContain("EZ bar devient Curl bar.");
    expect(html).toContain("Barbell curl, du 01/01/2026 au 31/03/2026");
    expect(loadReferenceParts(h.db).emptyWeights?.has("EZ bar")).toBe(true);

    const checked = await h.form(
      "/data/empty-weights",
      { ...fields, confirm: "1", check: "1" },
      { cookie },
    );
    expect(checked.status).toBe(204);
    const saved = await h.form(
      "/data/empty-weights",
      { ...fields, confirm: "1" },
      { cookie },
    );
    expect(saved.status).toBe(303);
    const parts = loadReferenceParts(h.db);
    expect([...(parts.emptyWeights?.keys() ?? [])]).toEqual([
      "Curl bar",
      "Training bar",
    ]);
    expect(parts.loadRules?.[0]?.entry).toEqual({
      kind: "add_empty_weight",
      equipment: "Curl bar",
    });
  });

  it("refuses to delete used equipment and asks before deleting unused", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    const used = await h.form(
      "/data/empty-weights",
      { original: "EZ bar", intent: "delete" },
      { cookie },
    );
    expect(used.status).toBe(409);
    expect(await used.text()).toContain("Cet équipement est utilisé");
    expect(loadReferenceParts(h.db).emptyWeights?.has("EZ bar")).toBe(true);

    const unused = { original: "Training bar", intent: "delete" };
    const asked = await h.form("/data/empty-weights", unused, { cookie });
    expect(asked.status).toBe(200);
    expect(await asked.text()).toContain(
      "Training bar sera supprimé. Aucune règle ne l&#39;utilise.",
    );
    const deleted = await h.form(
      "/data/empty-weights",
      { ...unused, confirm: "1" },
      { cookie },
    );
    expect(deleted.status).toBe(303);
    expect(loadReferenceParts(h.db).emptyWeights?.has("Training bar")).toBe(
      false,
    );
  });
});

describe("editing standards by hand", () => {
  // The example standards: bench-press, barbell-curl, push-up and plank, each at 60 and
  // 80 kg over five levels; bench-press is used by Bench press.
  const rowFields = (
    standard: string,
    bodyweight: string,
    levels: readonly string[],
    extra: Record<string, string> = {},
  ) =>
    new URLSearchParams([
      ["standard", standard],
      ["original", ""],
      ["bodyweight", bodyweight],
      ...levels.map((l): [string, string] => ["level", l]),
      ["intent", "save"],
      ...Object.entries(extra),
    ]);

  it("creates a draft that counts only from its second weight", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    expect(await (await h.get("/data", cookie)).text()).toContain(
      'href="/data/standards"',
    );
    const list = await (await h.get("/data/standards", cookie)).text();
    expect(list.indexOf("<strong>barbell-curl")).toBeLessThan(
      list.indexOf("<strong>bench-press"),
    );
    expect(list).toContain("2 poids · 1 exercice");

    const taken = await h.form(
      "/data/standards",
      { original: "", key: "plank", intent: "save" },
      { cookie },
    );
    expect(taken.status).toBe(400);
    const created = await h.form(
      "/data/standards",
      { original: "", key: " front-squat ", intent: "save" },
      { cookie },
    );
    expect(created.headers.get("location")).toBe(
      "/data/standards/standard?key=front-squat&draft=1&created=1",
    );
    expect(loadReferenceParts(h.db).standards?.has("front-squat")).toBe(false);
    expect(await (await h.get("/data/standards", cookie)).text()).toContain(
      "Brouillon · 0 poids",
    );
    expect(await (await h.get("/data/exercises/new", cookie)).text()).toContain(
      "front-squat (brouillon)",
    );

    const first = await h.form(
      "/data/standards/row",
      rowFields("front-squat", "90", ["60", "90", "120", "150", "180"], {
        draft: "1",
      }),
      { cookie },
    );
    expect(first.status).toBe(303);
    expect(loadStandardDrafts(h.db).get("front-squat")).toHaveLength(1);
    const flat = await h.form(
      "/data/standards/row",
      rowFields("front-squat", "70", ["50", "50", "100", "130", "160"], {
        draft: "1",
      }),
      { cookie },
    );
    expect(flat.status).toBe(400);
    expect(await flat.text()).toContain(
      "Niveau 2 : il doit être plus grand que le niveau 1.",
    );
    const second = await h.form(
      "/data/standards/row",
      rowFields("front-squat", "70,5", ["50", "75", "100", "130", "160"], {
        draft: "1",
      }),
      { cookie },
    );
    expect(second.headers.get("location")).toBe(
      "/data/standards/standard?key=front-squat&completed=1",
    );
    expect(loadStandardDrafts(h.db).size).toBe(0);
    expect(loadReferenceParts(h.db).standards?.get("front-squat")).toEqual([
      { bodyweight: 70.5, thresholds: [50, 75, 100, 130, 160] },
      { bodyweight: 90, thresholds: [60, 90, 120, 150, 180] },
    ]);
    const screen = await (
      await h.get(
        "/data/standards/standard?key=front-squat&completed=1",
        cookie,
      )
    ).text();
    expect(screen).toContain("70,5 kg");
    expect(screen).toContain("50 · 75 · 100 · 130 · 160");
  });

  it("renames a standard after asking and keeps two weights", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    const ask = await h.form(
      "/data/standards",
      { original: "bench-press", key: "bench", intent: "save" },
      { cookie },
    );
    expect(ask.status).toBe(200);
    const asked = await ask.text();
    expect(asked).toContain("bench-press devient bench.");
    expect(asked).toContain("<li>Bench press</li>");
    const renamed = await h.form(
      "/data/standards",
      { original: "bench-press", key: "bench", intent: "save", confirm: "1" },
      { cookie },
    );
    expect(renamed.headers.get("location")).toBe(
      "/data/standards/standard?key=bench&renamed=1",
    );
    const parts = loadReferenceParts(h.db);
    expect(parts.exercises?.get("Bench press")?.standard).toBe("bench");
    expect([...(parts.standards?.keys() ?? [])][0]).toBe("bench");

    const used = await h.form(
      "/data/standards",
      { original: "bench", intent: "delete" },
      { cookie },
    );
    expect(used.status).toBe(409);
    expect(await used.text()).toContain(
      'href="/data/exercises/edit?name=Bench%20press"',
    );

    const last = await h.form(
      "/data/standards/row",
      { standard: "bench", original: "60", intent: "delete" },
      { cookie },
    );
    expect(last.status).toBe(409);
    expect(await last.text()).toContain("garde au moins deux poids");

    const third = await h.form(
      "/data/standards/row",
      rowFields("bench", "100", ["50", "70", "100", "130", "170"]),
      { cookie },
    );
    expect(third.status).toBe(303);
    const remove = { standard: "bench", original: "60", intent: "delete" };
    expect(
      await (await h.form("/data/standards/row", remove, { cookie })).text(),
    ).toContain("La ligne 60 kg de bench sera supprimée.");
    const removed = await h.form(
      "/data/standards/row",
      { ...remove, confirm: "1" },
      { cookie },
    );
    expect(removed.headers.get("location")).toBe(
      "/data/standards/standard?key=bench&deleted=60",
    );
    expect(
      loadReferenceParts(h.db)
        .standards?.get("bench")
        ?.map((r) => r.bodyweight),
    ).toEqual([80, 100]);
  });

  it("keeps a draft apart from a standard of the same name a file brings", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    saveStandardDraft(h.db, "squat", [
      { bodyweight: 80, thresholds: [60, 90, 120, 150, 180] },
    ]);
    const parts = loadReferenceParts(h.db);
    saveReferenceParts(h.db, {
      standards: new Map([
        ...(parts.standards ?? []),
        [
          "squat",
          [
            { bodyweight: 60, thresholds: [40, 60, 80, 100, 120] },
            { bodyweight: 80, thresholds: [50, 70, 90, 110, 130] },
          ],
        ],
      ]),
    });
    const list = await (await h.get("/data/standards", cookie)).text();
    expect(list).toContain(
      'href="/data/standards/standard?key=squat&amp;draft=1"',
    );
    expect(list).toContain('href="/data/standards/standard?key=squat"');
    const complete = await h.form(
      "/data/standards/row",
      rowFields("squat", "100", ["70", "100", "130", "160", "190"], {
        draft: "1",
      }),
      { cookie },
    );
    expect(complete.status).toBe(409);
    expect(await complete.text()).toContain("Renommez le brouillon");
    expect(loadStandardDrafts(h.db).get("squat")).toHaveLength(1);

    const deleted = await h.form(
      "/data/standards",
      { original: "squat", draft: "1", intent: "delete", confirm: "1" },
      { cookie },
    );
    expect(deleted.status).toBe(303);
    expect(loadStandardDrafts(h.db).size).toBe(0);
    expect(loadReferenceParts(h.db).standards?.get("squat")).toHaveLength(2);
  });

  it("says incomplete standard for an exercise whose standard is a draft", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    importSets(h.db, readHevyExportFile(`${EXAMPLES_DIR}/hevy-workouts.csv`));
    saveStandardDraft(h.db, "push", []);
    const exercises = new Map(loadReferenceParts(h.db).exercises);
    const pushUp = exercises.get("Push-up");
    if (pushUp === undefined) throw new Error("Push-up missing");
    exercises.set("Push-up", { ...pushUp, standard: "push" });
    saveReferenceParts(h.db, { exercises });
    expect(await (await h.get("/", cookie)).text()).toContain(
      "standard incomplet",
    );
    expect(await (await h.get("/exercise/Push-up", cookie)).text()).toContain(
      "standard incomplet",
    );
  });
});

describe("editing level percentiles by hand", () => {
  // The example anchors are [0, 8, 25, 55, 85, 97]: five levels. The four example
  // standards have rows at 60 and 80 kg, so eight rows.
  const STANDARDS = ["bench-press", "barbell-curl", "push-up", "plank"];
  const key = (standard: string, bodyweight: number, draft = false) =>
    pendingRowKey({ standard, draft, bodyweight });
  const levelFields = (
    percentile: string,
    values: readonly (readonly [string, string])[],
    extra: readonly (readonly [string, string])[] = [],
  ) =>
    new URLSearchParams([
      ["levels", "5"] as [string, string],
      ["percentile", percentile],
      ...values.flatMap(([row, value]): [string, string][] => [
        ["row", row],
        ["value", value],
      ]),
      // The button pressed: "Save" unless `extra` names another.
      ...(extra.some(([name]) => name === "intent")
        ? []
        : [["intent", "save"] as [string, string]]),
      ...extra.map(([name, value]): [string, string] => [name, value]),
    ]);
  /** A value above level 5 for every example row. */
  const everyRow = (): [string, string][] =>
    STANDARDS.flatMap((standard) =>
      [60, 80].map((bw): [string, string] => [key(standard, bw), "999"]),
    );

  it("saves the list of percentiles, each from 0 to 100", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    expect(await (await h.get("/data", cookie)).text()).toContain(
      'href="/data/percentiles"',
    );
    const screen = await (await h.get("/data/percentiles", cookie)).text();
    expect(screen).toContain("Niveau 5 (%)");
    expect(screen).toContain("Supprimer le niveau 5");
    const anchors = (values: readonly string[]) =>
      new URLSearchParams([
        ["levels", "5"],
        ...values.map((v): [string, string] => ["anchor", v]),
        ["intent", "save"],
      ]);
    const above = await h.form(
      "/data/percentiles",
      anchors(["0", "8", "25", "55", "85", "101"]),
      { cookie },
    );
    expect(above.status).toBe(400);
    expect(await above.text()).toContain("de 0 à 100");
    const saved = await h.form(
      "/data/percentiles",
      anchors(["0", "8", "25", "55", "85", "97,5"]),
      { cookie },
    );
    expect(saved.headers.get("location")).toBe("/data/percentiles?saved=1");
    expect(loadReferenceParts(h.db).percentileAnchors).toEqual([
      0, 8, 25, 55, 85, 97.5,
    ]);
    expect(loadReferenceNotes(h.db, "percentile-anchors.json")).not.toEqual([]);
  });

  it("adds a level once every row has it, drafts included", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    saveStandardDraft(h.db, "squat", [
      { bodyweight: 80, thresholds: [60, 90, 120, 150, 180] },
    ]);
    const screen = await (
      await h.get("/data/percentiles/level", cookie)
    ).text();
    expect(screen).toContain("Nouveau niveau 6");
    expect(screen).toContain("Niveau 5 : 115");
    expect(screen).not.toContain("Rangs entre");

    const low = await h.form(
      "/data/percentiles/level",
      levelFields("99", [[key("bench-press", 60), "100"]]),
      { cookie },
    );
    expect(low.status).toBe(400);
    expect(await low.text()).toContain(
      "bench-press, 60 kg : la valeur doit être plus grande que 115",
    );
    const some = await h.form(
      "/data/percentiles/level",
      levelFields("99", [
        [key("bench-press", 60), "140"],
        [key("plank", 80), ""],
      ]),
      { cookie },
    );
    expect(some.headers.get("location")).toBe(
      "/data/percentiles/level?saved=1",
    );
    expect(loadPendingLevel(h.db)?.values.size).toBe(1);
    expect(loadReferenceParts(h.db).percentileAnchors).toHaveLength(6);
    expect(await (await h.get("/data/standards", cookie)).text()).toContain(
      "Niveau 6 en cours : 1 ligne sur 9 remplie.",
    );
    expect(
      await (await h.get("/data/percentiles", cookie)).text(),
    ).not.toContain("Supprimer le niveau 5");

    // A rename carries the value typed for the standard.
    await h.form(
      "/data/standards",
      { original: "bench-press", key: "bench", intent: "save", confirm: "1" },
      { cookie },
    );
    expect([...(loadPendingLevel(h.db)?.values.keys() ?? [])]).toEqual([
      key("bench", 60),
    ]);

    const rows = everyRow().map(([row, v]): [string, string] => [
      row.replace('"bench-press"', '"bench"'),
      v,
    ]);
    const withoutDraft = await h.form(
      "/data/percentiles/level",
      levelFields("99", rows),
      { cookie },
    );
    expect(withoutDraft.status).toBe(303);
    expect(loadPendingLevel(h.db)?.values.size).toBe(8);
    const done = await h.form(
      "/data/percentiles/level",
      levelFields("99", [...rows, [key("squat", 80, true), "200"]]),
      { cookie },
    );
    expect(done.headers.get("location")).toBe("/data/percentiles?added=6");
    expect(loadPendingLevel(h.db)).toBeUndefined();
    const parts = loadReferenceParts(h.db);
    expect(parts.percentileAnchors).toEqual([0, 8, 25, 55, 85, 97, 99]);
    expect(parts.standards?.get("bench")?.[0]?.thresholds).toEqual([
      30, 45, 65, 90, 115, 999,
    ]);
    expect(loadStandardDrafts(h.db).get("squat")?.[0]?.thresholds).toEqual([
      60, 90, 120, 150, 180, 200,
    ]);
  });

  it("asks the ranks of the new gap on a level scale", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    saveReferenceParts(h.db, {
      scale: {
        scale: {
          basis: "level",
          levels: ["A", "B", "C", "D", "E"].map((n) => ({ divisions: [n] })),
          top: "Top",
        },
        emblems: new Map(),
      },
    });
    expect(
      await (await h.get("/data/percentiles/level", cookie)).text(),
    ).toContain("Rangs entre Niveau 5 et Niveau 6");
    const more = await h.form(
      "/data/percentiles/level",
      levelFields(
        "99",
        [],
        [
          ["rank", "F1"],
          ["intent", "addRank"],
        ],
      ),
      { cookie },
    );
    expect(await more.text()).toContain('id="pending-rank-1"');
    const taken = await h.form(
      "/data/percentiles/level",
      levelFields("99", everyRow(), [["rank", "Top"]]),
      { cookie },
    );
    expect(taken.status).toBe(400);
    const noRanks = await h.form(
      "/data/percentiles/level",
      levelFields("99", everyRow()),
      { cookie },
    );
    expect(noRanks.headers.get("location")).toBe(
      "/data/percentiles/level?saved=1",
    );
    const done = await h.form(
      "/data/percentiles/level",
      levelFields("99", everyRow(), [
        ["rank", "F1"],
        ["rank", ""],
        ["rank", "F2"],
      ]),
      { cookie },
    );
    expect(done.headers.get("location")).toBe("/data/percentiles?added=6");
    const scale = loadReferenceParts(h.db).scale?.scale;
    expect(scale?.basis === "level" && scale.levels.at(-1)).toEqual({
      divisions: ["F1", "F2"],
    });
  });

  it("deletes the top level after asking, its gap's ranks with it", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    saveReferenceParts(h.db, {
      scale: {
        scale: {
          basis: "level",
          levels: ["A", "B", "C", "D", "E"].map((n) => ({ divisions: [n] })),
          top: "Top",
        },
        emblems: new Map([
          ["E", { color: "#ffffff", dots: null, family: null }],
        ]),
      },
    });
    const ask = await h.form(
      "/data/percentiles",
      { levels: "5", intent: "deleteLevel" },
      { cookie },
    );
    const asked = await ask.text();
    expect(asked).toContain(
      "Le niveau 5 (97 %) sera supprimé, avec sa valeur dans 8 lignes des standards.",
    );
    expect(asked).toContain("seront aussi supprimés : E.");
    const stale = await h.form(
      "/data/percentiles",
      { levels: "4", intent: "deleteLevel", confirm: "1" },
      { cookie },
    );
    expect(stale.status).toBe(409);
    const done = await h.form(
      "/data/percentiles",
      { levels: "5", intent: "deleteLevel", confirm: "1" },
      { cookie },
    );
    expect(done.headers.get("location")).toBe("/data/percentiles?deleted=5");
    const parts = loadReferenceParts(h.db);
    expect(parts.percentileAnchors).toEqual([0, 8, 25, 55, 85]);
    expect(parts.standards?.get("plank")?.[0]?.thresholds).toHaveLength(4);
    const scale = parts.scale?.scale;
    expect(scale?.basis === "level" && scale.levels).toHaveLength(4);
    expect(loadRankEmblems(h.db).has("E")).toBe(false);
  });

  it("drops a level being added when a file changes the number of levels", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    await h.form(
      "/data/percentiles/level",
      levelFields("99", [[key("plank", 60), "999"]]),
      { cookie },
    );
    // Same number of levels: kept.
    expect(
      saveReferenceParts(h.db, { percentileAnchors: [0, 8, 25, 55, 85, 96] }),
    ).toBeUndefined();
    expect(loadPendingLevel(h.db)).toBeDefined();
    const removed = await h.form(
      "/data/reference/remove",
      { file: "percentile-anchors.json", confirm: "1" },
      { cookie },
    );
    expect(await removed.text()).toContain(
      "Niveau 6 en cours abandonné : le fichier change le nombre de niveaux.",
    );
    expect(loadPendingLevel(h.db)).toBeUndefined();
  });

  it("cancels a level being added after asking", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    await h.form(
      "/data/percentiles/level",
      levelFields("99", [[key("plank", 60), "999"]]),
      { cookie },
    );
    const ask = await h.form(
      "/data/percentiles/level",
      { levels: "5", intent: "cancel" },
      { cookie },
    );
    expect(await ask.text()).toContain(
      "Le niveau 6 et 1 valeur remplie seront supprimés.",
    );
    const done = await h.form(
      "/data/percentiles/level",
      { levels: "5", intent: "cancel", confirm: "1" },
      { cookie },
    );
    expect(done.headers.get("location")).toBe("/data/percentiles?cancelled=6");
    expect(loadPendingLevel(h.db)).toBeUndefined();
  });
  it("starts the percentiles from nothing, then standards can follow", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    // Before any percentile, a standard's row form points to the percentiles screen.
    await h.form(
      "/data/standards",
      { original: "", key: "squat", intent: "save" },
      { cookie },
    );
    const noLevels = await (
      await h.get("/data/standards/row/new?key=squat&draft=1", cookie)
    ).text();
    expect(noLevels).toContain("les percentiles des niveaux, ou chargez");
    expect(noLevels).toContain('<a class="button" href="/data/percentiles">');
    const empty = await (await h.get("/data/percentiles", cookie)).text();
    expect(empty).toContain("Aucun percentile. Remplissez « Zéro »");
    expect(empty).toContain('id="anchor-2"');
    expect(empty).not.toContain('id="anchor-3"');
    expect(empty).toContain('data-add-field="anchors"');
    expect(empty).not.toContain("Supprimer le niveau");
    const anchors = (
      levels: string,
      values: readonly string[],
      intent = "save",
    ) =>
      new URLSearchParams([
        ["levels", levels],
        ...values.map((v): [string, string] => ["anchor", v]),
        ["intent", intent],
      ]);

    // Without the script, "+ Add a level" sends the page back with a field more.
    const more = await h.form(
      "/data/percentiles",
      anchors("0", ["0", "20", ""], "addLevel"),
      { cookie },
    );
    expect(more.status).toBe(200);
    const moreText = await more.text();
    expect(moreText).toContain('id="anchor-3"');
    expect(moreText).toContain("Niveau 3 (%)");
    expect(moreText).toContain('value="20"');

    const stale = await h.form(
      "/data/percentiles",
      anchors("5", ["0", "20", "60", "95"]),
      { cookie },
    );
    expect(stale.status).toBe(409);
    const saved = await h.form(
      "/data/percentiles",
      anchors("0", ["0", "20", "60", "95"]),
      { cookie },
    );
    expect(saved.headers.get("location")).toBe("/data/percentiles?saved=1");
    const parts = loadReferenceParts(h.db);
    expect(parts.percentileAnchors).toEqual([0, 20, 60, 95]);
    expect(parts.standards).toBeUndefined();
    expect(await (await h.get("/data/percentiles", cookie)).text()).toContain(
      "Supprimer le niveau 3",
    );

    // A standard now gets its three levels from the anchors.
    const row = (bodyweight: string, levels: readonly string[]) =>
      new URLSearchParams([
        ["standard", "squat"],
        ["original", ""],
        ["bodyweight", bodyweight],
        ...levels.map((l): [string, string] => ["level", l]),
        ["intent", "save"],
        ["draft", "1"],
      ]);
    expect(
      (
        await h.form("/data/standards/row", row("60", ["40", "70", "100"]), {
          cookie,
        })
      ).status,
    ).toBe(303);
    expect(
      (
        await h.form("/data/standards/row", row("80", ["50", "90", "130"]), {
          cookie,
        })
      ).status,
    ).toBe(303);
    expect(loadReferenceParts(h.db).standards?.get("squat")).toHaveLength(2);
  });
});

describe("editing the rank scale by hand", () => {
  // The example scale: 25 ranks by percentile, Iron 1 to Titan, no ceiling, and the
  // example anchors [0, 8, 25, 55, 85, 97].
  const savedScale = (h: ReturnType<typeof setup>) => {
    const scale = loadReferenceParts(h.db).scale?.scale;
    if (scale?.basis !== "percentile") throw new Error("no percentile scale");
    return scale;
  };
  const rankFields = (fields: Record<string, string>) =>
    new URLSearchParams({
      original: "",
      name: "",
      share: "",
      color: "",
      otherColor: "#8a9099",
      dots: "",
      family: "",
      newFamily: "",
      after: "",
      intent: "save",
      ...fields,
    });

  it("lists the ranks from the highest with their total, and saves the ceiling", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    expect(await (await h.get("/data", cookie)).text()).toContain(
      'href="/data/scale"',
    );
    const screen = await (await h.get("/data/scale", cookie)).text();
    expect(screen.indexOf("<strong>Titan</strong>")).toBeLessThan(
      screen.indexOf("<strong>Iron 1</strong>"),
    );
    expect(screen).toContain("7,6 % · Iron");
    expect(screen).toContain("Total : 100 %");
    expect(screen).toContain("Niveau 5 (97 %)");

    const ceiling = (choice: string, other = "") =>
      h.form(
        "/data/scale",
        new URLSearchParams({
          intent: "ceiling",
          ceiling: choice,
          otherCeiling: other,
        }),
        { cookie },
      );
    const refused = await ceiling("other", "0");
    expect(refused.status).toBe(400);
    expect(await refused.text()).toContain("plus grand que 0");
    expect((await ceiling("97")).headers.get("location")).toBe(
      "/data/scale?ceiling=1#ceiling",
    );
    expect(savedScale(h).ceiling).toBe(97);
    const ceilingNoted = () =>
      loadReferenceNotes(h.db, "scale.json").some(
        (n) => n.rowKey === "ceiling",
      );
    await ceiling("other", "99,5");
    expect(savedScale(h).ceiling).toBe(99.5);
    // Noted against the file sent, so a merge keeps the hand edit.
    expect(ceilingNoted()).toBe(true);
    expect(await (await h.get("/data/scale", cookie)).text()).toMatch(
      /value="other" selected[^>]*>Autre valeur/,
    );
    await ceiling("none");
    expect(savedScale(h).ceiling).toBeNull();
    expect(ceilingNoted()).toBe(false);
  });

  it("adds a rank above the highest, then renames and moves it", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    const form = await (await h.get("/data/scale/new", cookie)).text();
    expect(form).toContain("Automatique (0)");
    expect(form).toContain('data-auto="Automatique (#)"');
    expect(form).toContain(
      '<span class="visually-hidden">Couleur de Iron 3, Iron 2, Iron 1</span>',
    );
    expect(form).toContain("En tête (le plus haut)");

    const taken = await h.form(
      "/data/scale",
      rankFields({ name: "Titan", share: "1" }),
      { cookie },
    );
    expect(taken.status).toBe(400);
    expect(await taken.text()).toContain("Le rang Titan est déjà dans l");
    const added = await h.form(
      "/data/scale",
      rankFields({
        name: "Mythic",
        share: "1,4",
        color: "other",
        otherColor: "#aa00ff",
        family: "+",
        newFamily: "Legends",
      }),
      { cookie },
    );
    expect(added.headers.get("location")).toBe("/data/scale?saved=Mythic");
    expect(savedScale(h).ranks.at(-1)).toEqual({ name: "Mythic", share: 1.4 });
    const listed = await (
      await h.get("/data/scale?saved=Mythic", cookie)
    ).text();
    expect(listed).toContain("Mythic enregistré.");
    expect(listed).toContain("Total : 101,4 %, ramené à 100 % au calcul");

    // The new colour is now a swatch, picked on the rank's form.
    const edit = await (
      await h.get("/data/scale/edit?name=Mythic", cookie)
    ).text();
    expect(edit).toMatch(/value="#aa00ff" checked/);

    await h.form(
      "/data/scale",
      rankFields({
        original: "Mythic",
        name: "Mythique",
        share: "1,4",
        color: "#aa00ff",
        family: "Legends",
        after: "Titan",
      }),
      { cookie },
    );
    const names = savedScale(h).ranks.map((r) => r.name);
    expect(names.slice(-2)).toEqual(["Mythique", "Titan"]);
    expect(loadReferenceParts(h.db).scale?.emblems.get("Mythique")).toEqual({
      color: "#aa00ff",
      dots: null,
      family: "Legends",
    });
    expect(names).not.toContain("Mythic");
  });

  it("moves a rank with ↑ ↓, but not out of its family", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    const move = (name: string, intent: string) =>
      h.form("/data/scale", new URLSearchParams({ name, intent }), { cookie });
    expect((await move("Iron 1", "up")).status).toBe(303);
    expect(
      savedScale(h)
        .ranks.slice(0, 2)
        .map((r) => r.name),
    ).toEqual(["Iron 2", "Iron 1"]);
    const split = await move("Iron 3", "up");
    expect(split.status).toBe(409);
    expect(await split.text()).toContain(
      "Les rangs de la famille Iron doivent se suivre",
    );
    const gone = await move("Nobody", "down");
    expect(gone.status).toBe(409);
    expect(await gone.text()).toContain("rien n&#39;a été déplacé");
  });

  it("deletes a rank after listing what holds it, before → after", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    importSets(h.db, readHevyExportFile(`${EXAMPLES_DIR}/hevy-workouts.csv`));
    const rows = currentRanks(loadRankingData(h.db)).rows;
    const overall = rows.find((r) => r.kind === "overall");
    if (overall?.kind !== "overall") throw new Error("no overall rank");
    const held = overall.rank;
    const holders = rows.filter(
      (r) => r.kind !== "unranked_exercise" && r.rank === held,
    );

    const form = await (
      await h.get(`/data/scale/edit?name=${encodeURIComponent(held)}`, cookie)
    ).text();
    expect(form).toContain('value="delete"');
    const ask = await h.form(
      "/data/scale",
      rankFields({ original: held, name: held, intent: "delete" }),
      { cookie },
    );
    expect(ask.status).toBe(200);
    const confirm = await ask.text();
    expect(confirm).toContain(`${held} sera supprimé de l&#39;échelle.`);
    expect(confirm).toMatch(new RegExp(`Rang global : ${held} → [^<]+</li>`));
    expect(confirm.match(/<li>[^<]* → [^<]*<\/li>/g)).toHaveLength(
      holders.length,
    );
    expect(savedScale(h).ranks).toHaveLength(25);

    const done = await h.form(
      "/data/scale",
      new URLSearchParams({ original: held, intent: "delete", confirm: "1" }),
      { cookie },
    );
    expect(done.headers.get("location")).toBe(
      `/data/scale?deleted=${encodeURIComponent(held)}`,
    );
    expect(savedScale(h).ranks.map((r) => r.name)).not.toContain(held);
    expect(loadReferenceParts(h.db).scale?.emblems.has(held)).toBe(false);
  });

  it("keeps the last rank of the scale", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    saveReferenceParts(h.db, {
      scale: {
        scale: {
          basis: "percentile",
          ceiling: null,
          ranks: [{ name: "Solo", share: 100 }],
        },
        emblems: new Map(),
      },
    });
    const refused = await h.form(
      "/data/scale",
      rankFields({ original: "Solo", name: "Solo", intent: "delete" }),
      { cookie },
    );
    expect(refused.status).toBe(409);
    expect(await refused.text()).toContain("garde au moins un rang");
    expect(savedScale(h).ranks).toHaveLength(1);
  });

  it("edits a level scale zone by zone, keeping its top rank and each zone's last rank", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    // The example standards have five levels: five zones, then the top rank.
    saveReferenceParts(h.db, {
      scale: {
        scale: {
          basis: "level",
          levels: [
            { divisions: ["Z0"] },
            { divisions: ["Z1"] },
            { divisions: ["Z2"] },
            { divisions: ["Z3a", "Z3b"] },
            { divisions: ["Z4"] },
          ],
          top: "Top",
        },
        emblems: new Map(),
      },
    });
    const levelScale = () => {
      const scale = loadReferenceParts(h.db).scale?.scale;
      if (scale?.basis !== "level") throw new Error("no level scale");
      return scale;
    };
    const screen = await (await h.get("/data/scale", cookie)).text();
    const heads = [
      "Rang du sommet",
      "Entre Niveau 4 et Niveau 5",
      "Entre Niveau 3 et Niveau 4",
      "Sous le niveau 1",
    ].map((head) => screen.indexOf(`<h2 class="zone-head">${head}</h2>`));
    expect(heads.every((at) => at > 0)).toBe(true);
    expect([...heads].sort((a, b) => a - b)).toEqual(heads);
    expect(screen).not.toContain("Plafond");

    const top = await (await h.get("/data/scale/edit?name=Top", cookie)).text();
    expect(top).toContain("Il se renomme, mais ne se supprime pas.");
    expect(top).not.toContain('value="delete"');
    expect(top).not.toContain('name="zone"');
    const fresh = await (await h.get("/data/scale/new", cookie)).text();
    expect(fresh).toMatch(/value="4" selected[^>]*>Entre Niveau 4 et Niveau 5/);
    expect(fresh).toContain("En tête de la zone");

    const send = (fields: Record<string, string>) =>
      h.form("/data/scale", rankFields(fields), { cookie });
    expect((await send({ name: "Z4b", zone: "4" })).status).toBe(303);
    expect(levelScale().levels[4]?.divisions).toEqual(["Z4", "Z4b"]);
    await send({ original: "Top", name: "Summit" });
    expect(levelScale().top).toBe("Summit");

    const lonely = await send({ original: "Z0", intent: "delete" });
    expect(lonely.status).toBe(409);
    expect(await lonely.text()).toContain(
      "« Sous le niveau 1 » garde au moins un rang",
    );
    const moved = await send({ original: "Z0", name: "Z0", zone: "3" });
    expect(moved.status).toBe(400);
    const summit = await send({ original: "Summit", intent: "delete" });
    expect(summit.status).toBe(409);
    expect(await summit.text()).toContain("ne se supprime pas");
    expect(
      (await send({ original: "Z3a", intent: "delete", confirm: "1" })).status,
    ).toBe(303);
    expect(levelScale().levels[3]?.divisions).toEqual(["Z3b"]);
  });

  it("changes the type after showing each rank before → after", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    expect(await (await h.get("/data/scale", cookie)).text()).toContain(
      'href="/data/scale/switch"',
    );
    const form = await (await h.get("/data/scale/switch", cookie)).text();
    expect(form).toContain("les parts disparaissent");
    expect(form).toMatch(/value="top" selected[^>]*>Rang du sommet/);
    const ranks = savedScale(h)
      .ranks.map((r) => r.name)
      .reverse();
    const values = ranks.map((_, i) =>
      i === 0 ? "top" : String(Math.min(4, Math.floor(((24 - i) * 5) / 24))),
    );
    const fields = (extra: [string, string][] = []) =>
      new URLSearchParams([
        ["intent", "switch"],
        ...ranks.flatMap((name, i): [string, string][] => [
          ["rank", name],
          ["value", values[i] ?? ""],
        ]),
        ...extra,
      ]);
    const ask = await h.form("/data/scale", fields(), { cookie });
    expect(ask.status).toBe(200);
    const confirm = await ask.text();
    expect(confirm).toContain("Titan : 0,4 % → Rang du sommet");
    expect(confirm).toContain("Iron 1 : 7,6 % → Sous le niveau 1");
    expect(loadReferenceParts(h.db).scale?.scale.basis).toBe("percentile");

    const done = await h.form("/data/scale", fields([["confirm", "1"]]), {
      cookie,
    });
    expect(done.headers.get("location")).toBe("/data/scale?switched=1");
    const level = loadReferenceParts(h.db).scale;
    expect(level?.scale).toMatchObject({ basis: "level", top: "Titan" });
    expect(level?.emblems.get("Titan")?.dots).toBe(8);

    // Back to percentiles: every share is asked.
    const back = await (await h.get("/data/scale/switch", cookie)).text();
    expect(back).toContain("Titan (%)");
    const missing = await h.form(
      "/data/scale",
      new URLSearchParams([
        ["intent", "switch"],
        ...ranks.flatMap((name): [string, string][] => [
          ["rank", name],
          ["value", ""],
        ]),
      ]),
      { cookie },
    );
    expect(missing.status).toBe(400);
    expect(await missing.text()).toContain("Titan : donnez une part");
  });

  it("starts from the example or from scratch with no scale saved", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    const screen = await (await h.get("/data/scale", cookie)).text();
    expect(screen).toContain("Aucune échelle.");
    expect(screen).toContain('value="example"');
    expect(screen).toContain('href="/data/scale/start"');
    expect((await h.get("/data/scale/new", cookie)).status).toBe(303);

    const example = await h.form(
      "/data/scale",
      new URLSearchParams({ intent: "example" }),
      { cookie },
    );
    expect(example.headers.get("location")).toBe("/data/scale?created=1");
    const copied = loadReferenceParts(h.db).scale;
    const file = readReferenceFiles(EXAMPLES_DIR);
    expect(copied?.scale).toEqual(file.scale);
    expect(copied?.emblems).toEqual(file.emblems);
    // Once a scale is saved, neither start is offered.
    expect((await h.get("/data/scale/start", cookie)).status).toBe(303);
  });

  it("starts a percentile scale or, once levels are known, a level scale", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    const start = (fields: Record<string, string>) =>
      h.form(
        "/data/scale",
        new URLSearchParams({ intent: "start", ...fields }),
        { cookie },
      );
    // No levels yet: only percentiles.
    const page = await (await h.get("/data/scale/start", cookie)).text();
    expect(page).toMatch(/value="level"[^>]*disabled/);
    expect(page).toContain('href="/data/percentiles"');
    expect((await start({ basis: "level" })).status).toBe(400);
    expect((await start({ basis: "percentile", first: " " })).status).toBe(400);
    expect(
      (await start({ basis: "percentile", first: "Rookie" })).headers.get(
        "location",
      ),
    ).toBe("/data/scale?created=1");
    expect(loadReferenceParts(h.db).scale?.scale).toEqual({
      basis: "percentile",
      ceiling: null,
      ranks: [{ name: "Rookie", share: 100 }],
    });

    const h2 = setup();
    const cookie2 = await loggedIn(h2);
    const parts = readReferenceFiles(EXAMPLES_DIR);
    saveReferenceParts(h2.db, {
      percentileAnchors: parts.percentileAnchors,
      standards: parts.standards,
    });
    const levelPage = await (await h2.get("/data/scale/start", cookie2)).text();
    expect(levelPage).toContain("Entre Niveau 4 et Niveau 5");
    const zones = Object.fromEntries(
      [0, 1, 2, 3, 4].map((i) => [`zone-${String(i)}`, `Z${String(i)}`]),
    );
    const twice = await h2.form(
      "/data/scale",
      new URLSearchParams({
        intent: "start",
        basis: "level",
        top: "Z4",
        ...zones,
      }),
      { cookie: cookie2 },
    );
    expect(twice.status).toBe(400);
    expect(await twice.text()).toContain("Le rang Z4 est déjà dans l");
    await h2.form(
      "/data/scale",
      new URLSearchParams({
        intent: "start",
        basis: "level",
        top: "Top",
        ...zones,
      }),
      { cookie: cookie2 },
    );
    expect(loadReferenceParts(h2.db).scale?.scale).toEqual({
      basis: "level",
      levels: [0, 1, 2, 3, 4].map((i) => ({ divisions: [`Z${String(i)}`] })),
      top: "Top",
    });
  });
});

describe("the access to the AI on the settings page", () => {
  let fake: FakeProvider;
  beforeAll(async () => {
    fake = await startFakeProvider();
  });
  afterAll(() => fake.close());

  const t = strings.settings.assistant;
  const KEY = "a-key-typed-for-the-tests"; // betterleaks:allow
  const access = () => ({
    provider: "compatible",
    address: fake.address,
    key: KEY,
  });
  async function start() {
    const h = setup();
    const cookie = await loggedIn(h);
    const send = (path: string, fields: Record<string, string> = {}) =>
      h.form(path, fields, { cookie });
    const settings = async (query = "") =>
      (await h.get(`/settings${query}`, cookie)).text();
    return { h, send, settings };
  }

  it("needs a login", async () => {
    const { h } = await start();
    for (const path of ["", "/model", "/test", "/delete"]) {
      const response = await h.form(`/settings/assistant${path}`, access());
      expect(response.headers.get("location")).toBe("/login");
    }
    expect(h.lines.join()).not.toContain("assistant_access");
  });

  it("saves the key without ever showing or logging it", async () => {
    const { h, send, settings } = await start();
    expect(await settings()).toContain(html(t.sent));
    const response = await send("/settings/assistant", {
      provider: "anthropic",
      key: KEY,
    });
    expect(response.headers.get("location")).toBe("/settings?assistant=saved");
    const page = await settings("?assistant=saved");
    expect(page).toContain(html(t.outcomes.saved));
    expect(page).toContain("Anthropic · clé …\u2060ests");
    expect(page).toContain("claude-sonnet-5-6");
    expect(page).not.toContain(KEY);
    expect(h.lines.at(-1)).toContain("assistant_access_saved");
    expect(h.lines.join()).not.toContain(KEY);
  });

  it("shows a refused form again, without the key", async () => {
    const { send } = await start();
    const response = await send("/settings/assistant", {
      ...access(),
      address: "not an address",
    });
    expect(response.status).toBe(400);
    const page = await response.text();
    expect(page).toContain(html(t.problems.address));
    expect(page).toContain('value="not an address"');
    expect(page).not.toContain(KEY);
  });

  it("offers the models of a provider that has no default one", async () => {
    const { send, settings } = await start();
    await send("/settings/assistant", access());
    fake.reply({ body: { data: [{ id: "small" }, { id: "large" }] } });
    const page = await settings("?assistant=saved");
    expect(page).toContain(t.noModel);
    expect(page).toContain('<option value="small">small</option>');
    expect(page).not.toContain(t.test);

    await send("/settings/assistant/model", { listed: "large", typed: "x" });
    expect(await settings("?assistant=model")).toContain(
      html(t.outcomes.model("large")),
    );
    await send("/settings/assistant/model", { listed: "", typed: " other " });
    expect(await settings()).toContain("<span>other</span>");
  });

  it("takes a typed name when the list cannot be read", async () => {
    const { send, settings } = await start();
    await send("/settings/assistant", access());
    fake.reply({ status: 401, body: { error: {} } });
    const page = await settings("?assistant=models");
    expect(page).toContain(html(strings.assistant.errors.key_refused));
    expect(page).toContain('name="typed"');
    expect(page).not.toContain('<select id="assistant-listed"');

    const response = await send("/settings/assistant/model", { typed: " " });
    expect(response.status).toBe(400);
    expect(await response.text()).toContain(html(t.problems.model));
  });

  it("asks the provider nothing when the page is only opened", async () => {
    const { send, settings } = await start();
    await send("/settings/assistant", access());
    await send("/settings/assistant/model", { typed: "small" });
    fake.reply({ body: { data: [] } });
    const page = await settings();
    expect(fake.requests).toEqual([]);
    // Asking takes a while, which the button says.
    expect(page).toContain(`data-wait="${t.loading}"`);
  });

  it("tests the model", async () => {
    const { send } = await start();
    await send("/settings/assistant", access());
    await send("/settings/assistant/model", { typed: "small" });
    const test = async () => (await send("/settings/assistant/test")).text();

    const call = { index: 0, id: "c1", function: { name: "check" } };
    fake.reply({ events: chatEvents([{ tool_calls: [call] }], "tool_calls") });
    expect(await test()).toContain(html(t.outcomes.works("small")));
    expect(fake.requests[0]?.body["model"]).toBe("small");

    fake.reply({ events: chatEvents([{ content: "OK" }], "stop") });
    expect(await test()).toContain(html(t.outcomes.noTools("small")));

    fake.reply({ status: 402, body: { error: { message: "pay" } } });
    expect(await test()).toContain(html(strings.assistant.errors.no_credit));

    // The provider's own words are text, never markup.
    fake.reply({ status: 400, body: { error: { message: "<b>no</b>" } } });
    expect(await test()).toContain("&lt;b&gt;no&lt;/b&gt;");
  });

  it("deletes the key", async () => {
    const { h, send, settings } = await start();
    await send("/settings/assistant", access());
    const response = await send("/settings/assistant/delete");
    expect(response.headers.get("location")).toBe(
      "/settings?assistant=deleted",
    );
    const page = await settings("?assistant=deleted");
    expect(page).toContain(html(t.outcomes.deleted));
    expect(page).not.toContain(fake.address);
    expect(h.lines.at(-1)).toContain("assistant_access_deleted");
  });
});

describe("the eye of the secret fields", () => {
  const eyes = (page: string) => page.match(/class="reveal"/g)?.length ?? 0;
  const secrets = (page: string) => page.match(/type="password"/g)?.length ?? 0;
  const SCRIPT = '<script type="module" src="/static/reveal.js"></script>';

  it("is on every password and key field, hidden until its script runs", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    for (const [path, session, fields] of [
      ["/login", undefined, 1],
      ["/settings", cookie, 7],
    ] as const) {
      const page = await (await h.get(path, session)).text();
      expect(secrets(page)).toBe(fields);
      expect(eyes(page)).toBe(fields);
      expect(page).toContain(SCRIPT);
    }
    const style = await (await h.get("/static/style.css")).text();
    expect(style).toContain(".reveal { display: none; }");
  });

  it("is on the fields that choose a password", () => {
    const pages = [
      <SetupAccountPage code="c" minLength={12} />,
      <ResetPasswordPage code="c" username="me" minLength={12} />,
    ].map((page) => renderToString(page));
    for (const page of pages) {
      expect(secrets(page)).toBe(2);
      expect(eyes(page)).toBe(2);
      expect(page).toContain(SCRIPT);
    }
  });
});

describe("the assistant", () => {
  let fake: FakeProvider;
  beforeAll(async () => {
    fake = await startFakeProvider();
  });
  afterAll(() => fake.close());

  const a = strings.assistant;
  const says = (content: string) => ({
    events: chatEvents([{ content }], "stop"),
  });
  /** An answer whose end never comes. */
  const starts = (content: string) => ({
    events: [{ choices: [{ index: 0, delta: { content } }] }],
    then: "wait" as const,
  });

  async function start(options: { readonly access?: boolean } = {}) {
    const h = setup();
    const cookie = await loggedIn(h);
    const send = (path: string, fields: Record<string, string> = {}) =>
      h.form(path, fields, { cookie });
    const get = (path: string) => h.get(path, cookie);
    const read = async (path: string) => (await get(path)).text();
    if (options.access !== false) {
      await send("/settings/assistant", {
        provider: "compatible",
        address: fake.address,
        "no-key": "on",
      });
      await send("/settings/assistant/model", { typed: "small" });
    }
    const ask = (question: string, conversation = "") =>
      send("/assistant/ask", { question, conversation });
    /** Waits until the page of a conversation holds a text. */
    const until = (path: string, wanted: string) =>
      vi.waitFor(async () => {
        const page = await read(path);
        expect(page).toContain(wanted);
        return page;
      });
    return { h, cookie, send, get, read, ask, until };
  }

  it("needs a login", async () => {
    const { h } = await start();
    for (const path of ["", "/new", "/1", "/1/live?phase=answer"]) {
      const response = await h.get(`/assistant${path}`);
      expect(response.headers.get("location")).toBe("/login");
    }
    for (const path of [
      "/ask",
      "/new/model",
      "/1/model",
      "/1/retry",
      "/1/stop",
      "/1/delete",
    ]) {
      const response = await h.form(`/assistant${path}`, { question: "Hi" });
      expect(response.headers.get("location")).toBe("/login");
    }
  });

  it("explains what it needs without a key", async () => {
    const { read, ask, h } = await start({ access: false });
    const page = await read("/assistant/new");
    expect(page).toContain(html(a.welcome.does));
    expect(page).toContain('href="/settings#assistant-card"');
    expect(page).not.toContain("<textarea");
    // A form left open in another tab still keeps the question.
    await ask("Hello");
    expect(listConversations(h.db)).toHaveLength(1);
    const kept = await read("/assistant/1");
    expect(kept).toContain(a.missing.access);
    expect(kept).not.toContain(html(a.errors.key_refused));
  });

  it("answers, then names the conversation", async () => {
    const { ask, until, read } = await start();
    fake.reply(says("**Fine**, <b>you</b>?"), says('"Small talk."'));
    const response = await ask("How are\r\nyou?");
    expect(response.headers.get("location")).toBe("/assistant/1");
    const page = await until("/assistant/1", "<h1>Small talk</h1>");
    expect(page).toContain("How are\nyou?");
    expect(page).toContain("<strong>Fine</strong>, &lt;b&gt;you&lt;/b&gt;?");
    expect(page).not.toContain("<live-answer");

    fake.reply(says("Yes."));
    await ask("Sure?", "1");
    await until("/assistant/1", "<p>Yes.</p>");
    // Its title stays, so nothing else is asked.
    expect(fake.requests).toHaveLength(1);
    const messages = fake.requests[0]?.body["messages"] as { role: string }[];
    expect(messages.map((m) => m.role)).toEqual([
      "system",
      "user",
      "assistant",
      "user",
    ]);
    expect(await read("/assistant/new")).toContain("Small talk");
  });

  it("says what the conversation takes, and its price once it has rates", async () => {
    const { ask, until, read, send } = await start();
    const u = a.usage;
    fake.reply(says("Fine."), says("Small talk"));
    await ask("How are you?");
    await until("/assistant/1", "<h1>Small talk</h1>");
    // The answer and the title are both billed; only the answer fills the context.
    const before = await read("/assistant/1?usage=open");
    expect(before).toContain(u.tokens("22"));
    expect(before).toContain(u.sentReceived("30", "14"));
    expect(before).toContain(html(u.noRates("small")));
    expect(before).toContain("/settings?rates=small#assistant-rates");
    expect(await read("/assistant/1")).not.toContain(u.billedHint);

    const rates = { model: "small", input: "1000", output: "5 000" };
    const refused = await send("/settings/assistant/rates", rates);
    expect(refused.status).toBe(400);
    const again = await refused.text();
    expect(again).toContain(strings.settings.assistant.rates.invalid);
    expect(again).toContain('value="5 000"');
    const saved = await send("/settings/assistant/rates", {
      ...rates,
      output: "5000",
    });
    const next = saved.headers.get("location") ?? "";
    expect(next).toBe("/settings?rates-saved=small");
    expect(await read(next)).toContain(strings.settings.assistant.rates.saved);

    // The list tells the context, which the page then compares to.
    fake.reply({ body: { data: [{ id: "small", context_length: 220 }] } });
    await read("/settings?assistant=models");
    const after = await read("/assistant/1?usage=open");
    expect(after.replace(/\s/g, " ")).toContain("10 % · environ 0,10 $");
    expect(after).toContain(u.of("22", "220"));
    expect(after).toContain(u.estimated);
  });

  it("shows nothing of the price before the first answer", async () => {
    const { ask, until, read } = await start();
    expect(await read("/assistant/new")).not.toContain("chat-spent");
    fake.reply({ status: 401, body: { error: {} } });
    await ask("How are you?");
    const page = await until("/assistant/1", a.retry);
    expect(page).not.toContain("chat-spent");
  });

  it("keeps the start of the question when no title comes", async () => {
    const { ask, until } = await start();
    fake.reply(says("Fine."), { status: 401, body: { error: {} } });
    await ask("How are you?");
    await until("/assistant/1", "<h1>How are you?</h1>");
    await until("/assistant/1", "<p>Fine.</p>");
  });

  it("sends the answer as it is written, then stops and keeps it", async () => {
    const { ask, get, send, until, read } = await start();
    fake.reply(starts("One **two"));
    await ask("Count");
    const page = await until("/assistant/1", "<strong>two</strong>");
    expect(page).toContain('data-source="/assistant/1/live?phase=answer"');
    expect(page).toContain('form="chat-stop"');

    const live = await get("/assistant/1/live?phase=answer");
    expect(live.headers.get("content-type")).toContain("text/event-stream");
    const written = live.text();
    await send("/assistant/1/stop");
    const events = await written;
    expect(events).toContain("event: text");
    expect(events).toContain("<strong>two</strong>");
    expect(events.trimEnd().endsWith("event: change\ndata:")).toBe(true);

    const stopped = await read("/assistant/1");
    expect(stopped).toContain("One **two");
    expect(stopped).toContain(html(a.errors.stopped));
    expect(stopped).not.toContain(a.retry);
  });

  it("does not send a finished answer again while its title is written", async () => {
    const { ask, get, send, until } = await start();
    fake.reply(says("Fine."), starts("Small"));
    await ask("How are you?");
    const page = await until("/assistant/1", "phase=title");
    expect(page.match(/<p>Fine\.<\/p>/g)).toHaveLength(1);

    const live = (await get("/assistant/1/live?phase=title")).text();
    // The next question takes over from the title.
    await ask("And now?", "1");
    expect((await live).trim()).toBe("event: change\ndata:");
    await send("/assistant/1/stop");
  });

  it("refuses a second question during an answer, and keeps it typed", async () => {
    const { ask, send } = await start();
    fake.reply(starts("One"));
    await ask("Count");
    const response = await ask("And <now>?", "1");
    expect(response.status).toBe(409);
    const page = await response.text();
    expect(page).toContain(html(a.refused.busy));
    expect(page).toContain("And &lt;now&gt;?</textarea>");
    await send("/assistant/1/stop");
  });

  it("refuses an empty question, a long one and a deleted conversation", async () => {
    const { ask, h } = await start();
    expect((await ask("  ")).status).toBe(400);
    expect((await ask("x".repeat(10_001))).status).toBe(400);
    const gone = await ask("Still there?", "7");
    expect(gone.status).toBe(410);
    expect(await gone.text()).toContain("Still there?</textarea>");
    expect(listConversations(h.db)).toEqual([]);
  });

  it("says why there is no answer and asks again", async () => {
    const { ask, until, send } = await start();
    fake.reply({ status: 402, body: { error: { message: "pay" } } });
    await ask("How are you?");
    const page = await until("/assistant/1", html(a.errors.no_credit));
    expect(page).toContain('action="/assistant/1/retry"');

    fake.reply(says("Fine."));
    await send("/assistant/1/retry");
    await until("/assistant/1", "<p>Fine.</p>");
    await vi.waitFor(() => {
      expect(fake.requests).toHaveLength(2);
    });
    // Nothing is left to answer.
    await send("/assistant/1/retry");
    expect(fake.requests).toHaveLength(2);
  });

  it("offers to ask again after a restart during an answer", async () => {
    const { h, read } = await start();
    startConversation(h.db, {
      role: "user",
      parts: [{ type: "text", text: "Lost?" }],
    });
    const page = await read("/assistant/1");
    expect(page).toContain(html(a.interrupted));
    expect(page).toContain(a.retry);
  });

  describe("choosing the model", () => {
    const shown = (page: string) =>
      /chat-model"[^>]*><span>(.*?)<\/span>/.exec(page)?.[1];
    const models = { body: { data: [{ id: "small" }, { id: "large" }] } };
    const asked = () => fake.requests.map(({ body }) => body["model"]);

    it("holds for its conversation only", async () => {
      const { ask, send, read, until } = await start();
      fake.reply(says("One."), says("Title"));
      await ask("First");
      await until("/assistant/1", "<h1>Title</h1>");

      fake.reply(models);
      const open = await read("/assistant/1?models=open");
      expect(open).toContain('<option value="small" selected="">');
      expect(open).toContain('<option value="large">');
      const response = await send("/assistant/1/model", { listed: "large" });
      expect(response.headers.get("location")).toBe("/assistant/1");
      expect(shown(await read("/assistant/1"))).toBe("large");
      expect(shown(await read("/assistant/new"))).toBe("small");

      fake.reply(says("Two."));
      await ask("Second", "1");
      await until("/assistant/1", "<p>Two.</p>");
      expect(asked()).toEqual(["large"]);

      // Another model in the settings is for the next conversations.
      await send("/settings/assistant/model", { typed: "other" });
      expect(shown(await read("/assistant/1"))).toBe("large");
      expect(shown(await read("/assistant/new"))).toBe("other");
    });

    it("keeps the model of its first question when the settings change", async () => {
      const { ask, send, read, until } = await start();
      fake.reply(says("One."), says("Title"));
      await ask("First");
      await until("/assistant/1", "<h1>Title</h1>");
      await send("/settings/assistant/model", { typed: "other" });
      expect(shown(await read("/assistant/1"))).toBe("small");
    });

    it("is carried to a new conversation with its first question", async () => {
      const { send, read, until } = await start();
      const response = await send("/assistant/new/model", { typed: "a/b c" });
      const address = response.headers.get("location") ?? "";
      expect(address).toBe("/assistant/new?model=a%2Fb+c");
      const page = await read(address);
      expect(shown(page)).toBe("a/b c");
      expect(page).toContain(
        '<input type="hidden" name="model" value="a/b c"/>',
      );
      expect(page).toContain("/assistant/new?model=a%2Fb+c&amp;list=hidden");

      fake.reply(says("One."), says("Title"));
      await send("/assistant/ask", { question: "Hi", model: "a/b c" });
      expect(shown(await until("/assistant/1", "<h1>Title</h1>"))).toBe(
        "a/b c",
      );
      expect(asked()).toEqual(["a/b c", "a/b c"]);
    });

    it("asks for a name left empty, and offers to type one without a list", async () => {
      const { send, read } = await start();
      fake.reply(models);
      const response = await send("/assistant/new/model", { typed: " " });
      expect(response.status).toBe(400);
      const page = await response.text();
      expect(page).toContain(html(strings.settings.assistant.problems.model));
      expect(page).toContain('<option value="" selected="">');

      fake.reply({ status: 500, body: {} });
      const typed = await read("/assistant/new?models=open");
      expect(typed).toContain(html(strings.settings.assistant.noList));
      expect(typed).toContain('name="typed"');
    });

    it("goes back to the settings with another provider", async () => {
      const { h, send, read } = await start();
      const first = {
        role: "user",
        parts: [{ type: "text", text: "Hi" }],
      } as const;
      startConversation(h.db, first, new Date(), "large");
      expect(shown(await read("/assistant/1"))).toBe("large");
      await send("/settings/assistant", { provider: "openai", key: "sk-x" });
      expect(shown(await read("/assistant/1"))).toBe("gpt-6.2-sol");
    });
  });

  it("opens where it was left, and not where a page is only drawn again", async () => {
    const { h, get } = await start();
    const first = {
      role: "user",
      parts: [{ type: "text", text: "Hi" }],
    } as const;
    startConversation(h.db, first);
    startConversation(h.db, first);
    const place = async () => (await get("/assistant")).headers.get("location");
    expect(await place()).toBe("/assistant/2");
    await get("/assistant/1");
    expect(await place()).toBe("/assistant/1");
    await get("/assistant/2?refresh=1");
    expect(await place()).toBe("/assistant/1");
    await get("/assistant/new");
    expect(await place()).toBe("/assistant/new");
    expect((await get("/assistant/9")).headers.get("location")).toBe(
      "/assistant/new",
    );
  });

  it("asks before deleting a conversation, and stops its answer", async () => {
    const { h, ask, read, send } = await start();
    fake.reply(starts("One"));
    await ask("Count");
    const page = await read("/assistant/new?list=open&delete=1");
    expect(page).toContain('action="/assistant/1/delete"');
    expect(listConversations(h.db)).toHaveLength(1);
    const response = await send("/assistant/1/delete", { back: "" });
    expect(response.headers.get("location")).toBe("/assistant/new?list=open");
    expect(listConversations(h.db)).toEqual([]);
  });

  it("remembers a hidden list in this browser", async () => {
    const { h, cookie, get, read } = await start();
    const hidden = await get("/assistant/new?list=hidden");
    const kept = cookieOf(hidden);
    expect(kept).toBe("liftrank_assistant_list=hidden");
    expect(await read("/assistant/new")).toContain("list-default");
    const again = await h.get("/assistant/new", `${cookie}; ${kept}`);
    expect(await again.text()).toContain("list-hidden");
  });

  describe("reading the data", () => {
    const r = a.read;
    /** A step that calls tools, after a few words when there are some. */
    const calls = (
      wanted: readonly (readonly [name: string, input: object | string])[],
      content = "",
    ) => ({
      events: chatEvents(
        [
          ...(content === "" ? [] : [{ content }]),
          {
            tool_calls: wanted.map(([name, input], index) => ({
              index,
              id: `c${String(index)}`,
              type: "function",
              function: {
                name,
                arguments:
                  typeof input === "string" ? input : JSON.stringify(input),
              },
            })),
          },
        ],
        "tool_calls",
      ),
    });
    /** What the provider received last: the results of the calls before. */
    const results = (request = 1) =>
      (
        fake.requests[request]?.body["messages"] as {
          role: string;
          content: string;
        }[]
      )
        .filter(({ role }) => role === "tool")
        .map(({ content }) => content);

    async function withData() {
      const started = await start();
      const { db } = started.h;
      saveReferenceData(db, readReferenceFiles(EXAMPLES_DIR));
      importSets(db, readHevyExportFile(`${EXAMPLES_DIR}/hevy-workouts.csv`));
      return started;
    }

    /** The results of one step of calls, in a conversation of its own. */
    async function reads(
      { ask, until }: Awaited<ReturnType<typeof start>>,
      ...wanted: (readonly [name: string, input: object | string])[]
    ) {
      fake.reply(calls(wanted), says("Done."));
      const response = await ask("Read");
      await until(response.headers.get("location") ?? "", "<p>Done.</p>");
      return results();
    }

    it("answers from what it read, and says what that was", async () => {
      const { ask, until, read, h } = await withData();
      fake.reply(
        calls([["current_ranks", {}]], "Let me look."),
        calls([
          ["read_exercise", { exercise: "bench PRESS", from: null }],
          ["current_ranks", {}],
        ]),
        says("**Iron**."),
        says("Title"),
      );
      await ask("My rank?");
      const page = await until("/assistant/1", "<h1>Title</h1>");
      expect(page).toContain(
        "<p>Let me look.</p><p><strong>Iron</strong>.</p>",
      );
      // Each thing once, by its name in the catalog.
      expect(page).toContain(html(r.label(`${r.ranks}, Bench press`)));

      const [ranks] = results(1);
      expect(ranks).toContain("Body weight used: 70 kg");
      const rank = /- Bench press \(Chest\): (.+?) \d+ points?,/.exec(
        ranks ?? "",
      )?.[1];
      expect(rank).toBeDefined();
      expect(await read("/")).toContain(html(rank ?? ""));
      expect(results(2)[1]).toContain("60 kg x 8 RIR 2; 60 kg x 7 RIR 0.5");

      // What was read stays out of the next question, and its content out of the database.
      expect(JSON.stringify(loadMessages(h.db, 1))).not.toContain("70 kg");
      fake.reply(says("Again."));
      await ask("And now?", "1");
      await until("/assistant/1", "<p>Again.</p>");
      expect(JSON.stringify(fake.requests[0]?.body["messages"])).not.toContain(
        "Body weight used",
      );
    });

    it("counts sets itself, warm-ups left out", async () => {
      const started = await withData();
      const period = { from: "2026-01-01", to: "2026-03-31" };
      const [weeks, chest, catalog, unknown] = await reads(
        started,
        ["count_training", { ...period, by: "week" }],
        ["count_training", { ...period, by: "exercise", muscle: "chest" }],
        ["find_exercises", { search: "PRESS" }],
        ["unknown_names", {}],
      );
      const logged = loadStoredSets(started.h.db).filter((s) => !s.set.warmup);
      expect(weeks).toContain(`${String(logged.length)} sets`);
      // The Monday of both sessions, 2 and 4 March.
      expect(weeks).toContain(
        `- 2026-03-02: 2 session days, ${String(logged.length)} sets`,
      );
      expect(chest).toContain("only Chest");
      expect(chest).toContain("- Bench press: ");
      expect(chest).not.toContain("- Plank: ");
      expect(catalog).toContain("- Bench press | Chest |");
      expect(catalog).not.toContain("- Plank |");
      expect(unknown).toContain(
        `${String(unlinkedNames(started.h.db).length)} unknown name`,
      );
    });

    it("reads a day, a period, the records and what a rank takes", async () => {
      const started = await withData();
      const [day, days, records, needs, weights] = await reads(
        started,
        ["read_session", { date: "2026-03-02" }],
        ["list_sessions", { from: "2026-03-03", to: "2026-12-31" }],
        ["read_records", {}],
        ["rank_needs", { exercise: "Bench press" }],
        ["read_body_weights", { to: "2026-02-01" }],
      );
      expect(day).toContain("- Bench press: 60 kg x 8 RIR 2");
      expect(days).toMatch(/^1 session day .*\n- 2026-03-04/);
      expect(records).toMatch(/^\d+ records? in all/);
      expect(needs).toContain("at 70 kg of body weight");
      expect(needs).toContain("to go");
      expect(weights).toContain("- 2026-01-01: 70 kg");
      expect(await started.read("/assistant/1")).toContain(
        html(
          r.label(
            [
              r.session("2026-03-02"),
              r.sessions + r.period("2026-03-03", "2026-12-31"),
              r.records(undefined),
              r.needs("Bench press"),
              r.bodyweights + r.period(undefined, "2026-02-01"),
            ].join(", "),
          ),
        ),
      );
    });

    it("tells the AI what is wrong with a call, without guessing", async () => {
      const started = await withData();
      const told = await reads(
        started,
        ["read_exercise", { exercise: "Bench" }],
        ["read_session", { date: "2026-02-30" }],
        ["read_session", { date: "2026-03-03" }],
        ["list_sessions", { from: "2026-03-02", to: "2026-03-01" }],
        ["count_training", { from: "2026-03-01", to: "2026-03-31" }],
        ["erase_everything", {}],
        ["read_exercise", '{"exercise"'],
      );
      expect(told[0]).toContain('No exercise of the catalog is named "Bench"');
      expect(told[1]).toContain("date: must be a real date");
      expect(told[2]).toContain("No session on 2026-03-03");
      expect(told[3]).toContain("from: must not be after to");
      expect(told[4]).toContain("by: ");
      expect(told[5]).toBe("No tool is named erase_everything.");
      expect(told[6]).toContain("Wrong input");
      // Nothing was read, so nothing is said.
      expect(await started.read("/assistant/1")).not.toContain("chat-read");
    });

    it("says that nothing is imported yet", async () => {
      const [ranks, weights] = await reads(
        await start(),
        ["current_ranks", {}],
        ["read_body_weights", {}],
      );
      expect(ranks).toContain("the reference files of the ranking");
      expect(weights).toBe("0 body weights recorded in all.");
    });

    it("says what is taken out of the ranking", async () => {
      const started = await withData();
      saveMarks(started.h.db, [
        { kind: "muscle", name: "Chest", counted: false },
      ]);
      const [ranks, exercise, day] = await reads(
        started,
        ["current_ranks", {}],
        ["read_exercise", { exercise: "Bench press" }],
        ["read_session", { date: "2026-03-02" }],
      );
      expect(ranks).toMatch(/Taken out[^]*- Chest, a muscle: would be /);
      expect(exercise).toContain("Out of the ranking (");
      expect(exercise).toContain("[out of the ranking]");
      expect(day).toContain("- Chest: out of the ranking, would be ");
    });

    it("never gives the account, whatever is read", async () => {
      const started = await withData();
      const period = { from: "2026-01-01", to: "2026-12-31" };
      await reads(
        started,
        ["current_ranks", {}],
        ["read_exercise", { exercise: "Bench press" }],
        ["list_sessions", period],
        ["read_session", { date: "2026-03-02" }],
        ["read_records", {}],
        ["count_training", { ...period, by: "month" }],
        ["find_exercises", {}],
        ["unknown_names", {}],
      );
      const sent = JSON.stringify(fake.requests.map(({ body }) => body));
      expect(sent).not.toContain("Enoal");
      expect(sent).not.toContain("scrypt");
    });

    it("stops reading at the limit, then asks for the answer", async () => {
      const { h, ask, until } = await withData();
      const many = Array.from(
        { length: MAX_READS + 1 },
        () => ["unknown_names", {}] as const,
      );
      // The last step calls again, as a model that ignores the request would.
      fake.reply(calls(many), calls([["current_ranks", {}]], "Enough."));
      await ask("Everything?");
      await until("/assistant/1", "<p>Enough.</p>");
      expect(results().at(-2)).toContain("unknown name");
      expect(results().at(-1)).toContain("used all its reads");
      expect(fake.requests[1]?.body["tool_choice"]).toBe("none");
      const last = loadMessages(h.db, 1).at(-1);
      expect(last?.parts.at(-1)).toEqual({
        type: "read",
        items: [{ what: "unknown" }],
      });
    });

    /** The same sessions again one and two weeks later, a little heavier each time. */
    async function withWeeks() {
      const started = await withData();
      const sets = readHevyExportFile(`${EXAMPLES_DIR}/hevy-workouts.csv`);
      for (const weeks of [1, 2]) {
        importSets(
          started.h.db,
          sets.map((s) => ({
            ...s,
            startedAt: s.startedAt.replace(/^\d{4}-\d{2}-\d{2}/, (date) =>
              dateOf(dayOf(date) + 7 * weeks),
            ),
            load: s.load === null ? null : s.load + 2.5 * weeks,
          })),
        );
      }
      return started;
    }

    it("shows the app's charts where the AI asks for them", async () => {
      const { ask, until, read } = await withWeeks();
      const c = a.chart;
      fake.reply(
        calls(
          [
            ["show_chart", { kind: "rank", exercise: "bench press" }],
            ["show_chart", { kind: "needs", exercise: "Bench press" }],
          ],
          "Look.",
        ),
        calls([
          ["show_chart", { kind: "compare", to: "2026-03-12" }],
          ["show_chart", { kind: "performance", exercise: "Bench press" }],
        ]),
        says("Going up."),
        says("Title"),
      );
      await ask("My bench?");
      const page = await until("/assistant/1", "<h1>Title</h1>");
      const order = [
        "<p>Look.</p>",
        html(c.rank("Bench press")),
        html(c.needs("Bench press")),
        html(strings.history.compare.chartAll),
        html(c.performance("Bench press")),
        "<p>Going up.</p>",
      ].map((wanted) => page.indexOf(wanted));
      expect(order.every((at) => at > 0)).toBe(true);
      expect(order).toEqual([...order].sort((x, y) => x - y));
      // Nothing was read, so nothing is said to be sent.
      expect(page).not.toContain("chat-read");
      // The script finds the data of each chart by an id of its own.
      const wanted = [...page.matchAll(/data-(?:chart|needed)="([^"]+)"/g)].map(
        ([, id]) => id,
      );
      expect(new Set(wanted).size).toBe(4);
      for (const id of wanted) {
        expect(page.split(`id="${id ?? ""}"`)).toHaveLength(2);
      }
      // The same curve as on the page of the exercise.
      const line = /class="line" d="([^"]+)"/.exec(
        await read("/exercise/Bench%20press"),
      )?.[1];
      expect(line).toBeDefined();
      expect(page).toContain(`d="${line ?? ""}"`);

      // The next question says what was shown, apart from what the AI wrote.
      fake.reply(says("Yes."));
      await ask("Sure?", "1");
      await until("/assistant/1", "<p>Yes.</p>");
      const sent = fake.requests[0]?.body["messages"] as {
        role: string;
        content: string;
      }[];
      const said = (role: string) =>
        sent.filter((m) => m.role === role).map((m) => m.content);
      expect(said("assistant")).toEqual(["Look.\n\nGoing up."]);
      expect(said("user")[1]).toContain('"kind":"rank"');
      expect(said("user")[1]).toMatch(/\n\nSure\?$/);
    });

    it("sends each chart once while the answer is written", async () => {
      const { ask, get } = await withData();
      fake.reply(
        calls([["show_chart", { kind: "rank" }]]),
        starts("It goes up"),
      );
      await ask("My rank?");
      const response = await get("/assistant/1/live?phase=answer");
      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      let seen = "";
      while (!seen.includes("It goes up")) {
        const chunk = await reader?.read();
        if (chunk?.done !== false) break;
        seen += decoder.decode(chunk.value as Uint8Array);
      }
      await reader?.cancel();
      expect(seen.match(/event: part/g)).toHaveLength(1);
      expect(seen).toContain('<div data-slot="part-live-0">');
      expect(seen.indexOf("event: part")).toBeLessThan(
        seen.indexOf("data-slot"),
      );
    });

    it("cuts a chart to its period, without calling its start the first session", async () => {
      const started = await withWeeks();
      await reads(started, [
        "show_chart",
        { kind: "rank", exercise: "Bench press", from: "2026-03-09" },
      ]);
      const page = await started.read("/assistant/1");
      const data = JSON.parse(
        /id="chart-\d+-0-data">(.+?)<\/script>/.exec(page)?.[1] ?? "",
      ) as { dates: string[]; changes: { text: string; trend: string }[] };
      expect(data.dates).toEqual(["09/03/2026", "16/03/2026"]);
      expect(data.changes).toHaveLength(1);
      expect(data.changes[0]?.trend).toBe("up");
      expect(data.changes[0]?.text).not.toBe(strings.history.tip.first);

      // An exercise taken out of the catalog since: a line instead of the chart.
      const ask = { kind: "performance", exercise: "Gone" } as const;
      addMessage(started.h.db, 1, {
        role: "assistant",
        parts: [{ type: "chart", ask }],
      });
      expect(await started.read("/assistant/1")).toContain(html(a.chart.gone));
    });

    it("tells the AI why a chart is not shown", async () => {
      const started = await withData();
      const answers = await reads(
        started,
        ["show_chart", { kind: "performance" }],
        ["show_chart", { kind: "compare", exercise: "Bench press" }],
        ["show_chart", { kind: "rank", muscle: "Chest", from: "2026-03-04" }],
        ["show_chart", { kind: "rank", exercise: "Bench" }],
        ["show_chart", { kind: "pie" }],
      );
      expect(answers[0]).toContain("exercise: needed");
      expect(answers[1]).toContain("compare takes a muscle");
      expect(answers[2]).toContain("at least two sessions");
      expect(answers[3]).toContain("find_exercises");
      expect(answers[4]).toContain("Wrong input. kind");
      expect(await started.read("/assistant/1")).not.toContain("chat-chart");
    });

    describe("proposing a change", () => {
      const k = a.card;
      const WEIGHT = { date: "2026-03-05", kg: 71.5 };
      const EFFECT = new RegExp(`${html(k.effect)}.*?</ul>`, "s");

      /** A conversation whose answer holds one card, and the buttons of a card. */
      async function proposes(name: string, input: object) {
        const started = await withData();
        fake.reply(calls([[name, input]], "Here."), says("Check it."));
        await started.ask("Do it");
        const path = "/assistant/1";
        const page = await started.until(path, "<p>Check it.</p>");
        /** With the token of the card as the page shows it. */
        const answer = async (button: string, token?: string) => {
          const shown = await started.read(path);
          const own = /name="token" value="([^"]+)"/.exec(shown)?.[1] ?? "";
          return started.send(`${path}/cards/1`, {
            token: token ?? own,
            answer: button,
          });
        };
        return { ...started, db: started.h.db, page, answer };
      }

      it("adds a body weight once approved, and not before", async () => {
        const { db, page, answer, read, ask, until } = await proposes(
          "propose_body_weight",
          WEIGHT,
        );
        expect(page.indexOf("<p>Here.</p>")).toBeLessThan(
          page.indexOf('class="approval"'),
        );
        expect(page.indexOf("<p>Check it.</p>")).toBeGreaterThan(
          page.indexOf('class="approval"'),
        );
        expect(page).toContain(html(k.title.bodyweight));
        expect(page).toContain("<dd>05/03/2026</dd>");
        expect(page).toContain("<dd>71,5 kg</dd>");
        expect(page).toContain(html(k.facts.weightOn("70", "01/01/2026")));
        const effect = EFFECT.exec(page)?.[0] ?? "";
        expect(effect).toContain(html(strings.marks.preview.overall));
        expect(effect.match(/<li>/g)).toHaveLength(3);
        expect(loadBodyweights(db)).toHaveLength(1);
        expect(loadCard(db, 1)?.state).toBe("proposed");

        const response = await answer("approve");
        expect(response.headers.get("location")).toBe("/assistant/1#card-1");
        const added = { date: "2026-03-05", bodyweight: 71.5 };
        expect(loadBodyweights(db)).toContainEqual(added);
        const after = await read("/assistant/1");
        expect(after).toContain(html(k.done.bodyweight("05/03/2026", "71,5")));
        expect(after).not.toContain('class="approval"');
        // The rank announced is the one the home page now shows.
        const overall = /<strong>(.+?)<\/strong>/.exec(effect)?.[1] ?? "";
        expect(overall).not.toBe("");
        const [rank = ""] = overall.split(" · ");
        expect(await read("/")).toContain(rank);

        // One card, one use.
        deleteBodyweight(db, "2026-03-05");
        await answer("approve");
        expect(loadBodyweights(db)).toHaveLength(1);

        fake.reply(says("Noted."));
        await ask("Thanks", "1");
        await until("/assistant/1", "<p>Noted.</p>");
        const sent = JSON.stringify(fake.requests[0]?.body["messages"]);
        expect(sent).toContain("The user approved it, so it is saved.");
      });

      it("saves nothing when refused", async () => {
        const { db, answer, read, ask, until } = await proposes(
          "propose_body_weight",
          WEIGHT,
        );
        await answer("refuse");
        await answer("approve");
        expect(loadBodyweights(db)).toHaveLength(1);
        expect(await read("/assistant/1")).toContain(
          html(k.unchanged(k.title.bodyweight)),
        );
        fake.reply(says("Fine."));
        await ask("No", "1");
        await until("/assistant/1", "<p>Fine.</p>");
        const sent = JSON.stringify(fake.requests[0]?.body["messages"]);
        expect(sent).toContain("The user refused it, so nothing is saved.");
      });

      it("can be approved after its refusal is undone, never after an approval", async () => {
        const { db, page, answer, read } = await proposes(
          "propose_body_weight",
          WEIGHT,
        );
        expect(page).not.toContain(html(k.undoRefusal));
        await answer("refuse");
        expect(await read("/assistant/1")).toContain(html(k.undoRefusal));

        // Its effect is that of the data of the moment.
        addBodyweight(db, { date: "2026-03-01", bodyweight: 69 });
        const response = await answer("undo");
        expect(response.headers.get("location")).toBe("/assistant/1#card-1");
        expect(loadBodyweights(db)).toHaveLength(2);
        const again = await read("/assistant/1");
        expect(again).toContain('class="approval"');
        expect(again).toContain(html(k.facts.weightOn("69", "01/03/2026")));

        await answer("approve");
        expect(loadBodyweights(db)).toHaveLength(3);
        expect(await read("/assistant/1")).not.toContain(html(k.undoRefusal));
        await answer("undo");
        expect(loadCard(db, 1)?.state).toBe("approved");
      });

      it("shows the card again when the data moved since", async () => {
        const { db, page, answer } = await proposes(
          "propose_body_weight",
          WEIGHT,
        );
        const shown = /name="token" value="([^"]+)"/.exec(page)?.[1];
        addBodyweight(db, { date: "2026-03-01", bodyweight: 69 });
        const moved = await answer("approve", shown);
        expect(moved.status).toBe(409);
        const again = await moved.text();
        expect(again).toContain(html(k.moved));
        expect(again).toContain(html(k.facts.weightOn("69", "01/03/2026")));
        expect(loadBodyweights(db)).toHaveLength(2);
        await answer("approve");
        expect(loadBodyweights(db)).toHaveLength(3);
      });

      it("says when the change is no longer possible", async () => {
        const { db, answer, read } = await proposes(
          "propose_body_weight",
          WEIGHT,
        );
        addBodyweight(db, { date: "2026-03-05", bodyweight: 80 });
        const line = html(k.impossible(k.title.bodyweight));
        expect(await read("/assistant/1")).toContain(line);
        await answer("approve");
        expect(loadCard(db, 1)?.state).toBe("outdated");
        expect(bodyweightOn(db, "2026-03-05")).toBe(80);
        expect(await read("/assistant/1")).toContain(line);
      });

      it("takes out the sets it names, and only them", async () => {
        const input = { date: "2026-03-02", exercise: "bench press" };
        const { db, page, answer, read } = await proposes("propose_sets_out", {
          ...input,
          sets: [2],
        });
        const bench = loadStoredSets(db).filter(
          ({ set }) => set.exercise === "Bench press" && !set.warmup,
        );
        expect(page).toContain("<dd><span>60 kg × 7</span></dd>");
        expect(bench.every(({ own }) => own === null)).toBe(true);
        await answer("approve");
        const out = loadStoredSets(db).filter(({ own }) => own === false);
        expect(out.map(({ id }) => id)).toEqual([bench[1]?.id]);
        expect(await read("/assistant/1")).toContain(
          html(k.done.marks(1, "Bench press", "02/03/2026")),
        );
      });

      it("takes out a whole day", async () => {
        const { db, page, answer } = await proposes("propose_sets_out", {
          date: "2026-03-02",
        });
        expect(page).toContain("Bench press : 60 kg × 8, 60 kg × 7");
        await answer("approve");
        const left = loadRankingViews(db).counted.sets.filter(
          (s) => s.date === "2026-03-02" && !s.warmup,
        );
        expect(left.map((s) => s.exercise)).not.toContain("Bench press");
      });

      it("links an unknown name once approved", async () => {
        const started = await withData();
        const { db } = started.h;
        importSets(
          db,
          readHevyExportFile(`${EXAMPLES_DIR}/hevy-workouts.csv`)
            .filter((set) => !set.warmup && set.load !== null)
            .slice(0, 1)
            .map((set) => ({ ...set, exercise: "My press", setNumber: 90 })),
        );
        const [unknown] = unlinkedNames(db).filter(
          (n) => n.name === "My press",
        );
        expect(unknown?.sets).toBe(1);
        fake.reply(
          calls([
            [
              "propose_exercise_link",
              { name: "My press", exercise: "bench press" },
            ],
          ]),
          says("Same one?"),
        );
        await started.ask("Link it");
        const page = await started.until("/assistant/1", "<p>Same one?</p>");
        expect(page).toContain("<dd>Bench press (Chest)</dd>");
        expect(unlinkedNames(db)).toContainEqual(unknown);
        await started.send("/assistant/1/cards/1", {
          token: /name="token" value="([^"]+)"/.exec(page)?.[1] ?? "",
          answer: "approve",
        });
        expect(unlinkedNames(db)).not.toContainEqual(unknown);
        expect(await started.read("/assistant/1")).toContain(
          html(k.done.exercise_name("My press", "Bench press")),
        );
      });

      it("tells the AI why a change is not proposed", async () => {
        const started = await withData();
        const day = "2026-03-02";
        const exercise = "Bench press";
        const answers = await reads(
          started,
          ["propose_body_weight", { date: "2999-01-01", kg: 70 }],
          ["propose_body_weight", { date: day, kg: 70.55 }],
          ["propose_body_weight", { date: "2026-01-01", kg: 71 }],
          ["propose_sets_out", { date: day, exercise, sets: [9] }],
          ["propose_sets_out", { date: day, sets: [1] }],
          ["propose_sets_out", { date: "2026-03-03" }],
          ["propose_exercise_link", { name: "Nope", exercise }],
        );
        expect(answers[0]).toContain("must not be after today");
        expect(answers[1]).toContain("at most one decimal");
        expect(answers[2]).toContain("70 kg is already recorded");
        expect(answers[3]).toContain("working sets of Bench press");
        expect(answers[4]).toContain("needs an exercise");
        expect(answers[5]).toContain("No working set");
        expect(answers[6]).toContain("is not an unknown name");
        expect(loadCard(started.h.db, 1)).toBeUndefined();
      });

      it("answers a card only from its own conversation", async () => {
        const { db, page, ask, until, send } = await proposes(
          "propose_body_weight",
          WEIGHT,
        );
        fake.reply(says("Other."));
        await ask("Else");
        await until("/assistant/2", "<p>Other.</p>");
        const token = /name="token" value="([^"]+)"/.exec(page)?.[1] ?? "";
        const card = { token, answer: "approve" };
        await send("/assistant/2/cards/1", card);
        await send("/assistant/1/cards/7", card);
        expect(loadBodyweights(db)).toHaveLength(1);
      });

      it("waits for the end of the answer, and keeps no card of a failed one", async () => {
        const { h, ask, until, send } = await withData();
        const propose = calls([["propose_body_weight", WEIGHT]], "Here.");
        fake.reply(propose, starts("And"));
        await ask("Add it");
        const live = await until("/assistant/1", "<p>And");
        expect(
          live.match(/<button[^>]+name="answer"[^>]+disabled/g),
        ).toHaveLength(2);
        expect(loadCard(h.db, 1)).toBeUndefined();
        await send("/assistant/1/stop");
        expect(loadCard(h.db, 1)?.state).toBe("proposed");

        fake.reply(propose, { status: 401, body: { error: {} } });
        await ask("Again", "1");
        const failed = await until("/assistant/1", html(a.retry));
        expect(failed.match(/class="approval"/g)).toHaveLength(1);
        expect(loadCard(h.db, 2)).toBeUndefined();
      });
    });

    it("says what was read when the answer stops or fails", async () => {
      const { ask, until, get, send } = await withData();
      fake.reply(calls([["current_ranks", {}]]), starts("You are"));
      await ask("My rank?");
      await until("/assistant/1", "<p>You are</p>");
      const live = (await get("/assistant/1/live?phase=answer")).text();
      await send("/assistant/1/stop");
      const line = html(r.label(r.ranks));
      expect(await live).toContain(line);
      expect(await until("/assistant/1", html(a.errors.stopped))).toContain(
        line,
      );

      fake.reply(calls([["current_ranks", {}]]), { status: 402, body: {} });
      await ask("And now?", "1");
      const failed = await until("/assistant/1", html(a.errors.no_credit));
      expect(failed.split(line)).toHaveLength(3);
    });
  });
});
