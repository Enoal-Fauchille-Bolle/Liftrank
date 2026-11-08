import { afterEach, describe, expect, it } from "vitest";
import { openDatabase, type OpenDatabase } from "../db/client.ts";
import { saveReferenceData } from "../db/reference.ts";
import { session, user } from "../db/schema.ts";
import { importSets } from "../db/sets.ts";
import { readHevyExportFile } from "../hevy/export.ts";
import { readReferenceFiles } from "../reference/files.ts";
import type { ReferenceData } from "../reference/types.ts";
import { EXAMPLES_DIR } from "../test-support/paths.ts";
import { createApp, SESSION_COOKIE } from "./app.tsx";
import { SetupCode } from "./auth/setup-code.ts";
import { LoginThrottle } from "./auth/throttle.ts";
import { strings } from "./strings.ts";

const open: OpenDatabase[] = [];
afterEach(() => {
  for (const database of open.splice(0)) database.close();
});

const CODE = "ABCD-EFGH-JKMN";
const PASSWORD = "a long enough passphrase"; // betterleaks:allow
const ORIGIN = "http://liftrank.lan";

// What @hono/node-server hands to the app for each connection.
const CONNECTION = {
  incoming: { socket: { remoteAddress: "192.0.2.7", remoteFamily: "IPv4" } },
};
// Hono escapes apostrophes when it renders a page.
const html = (text: string) => text.replaceAll("'", "&#39;");

function setup() {
  const database = openDatabase(":memory:");
  open.push(database);
  let time = Date.parse("2026-11-04T10:00:00Z");
  const lines: string[] = [];
  const app = createApp({
    db: database.db,
    setupCode: new SetupCode(CODE),
    throttle: new LoginThrottle(() => time),
    log: (line) => lines.push(line),
    now: () => new Date(time),
    passwordParams: { N: 2 ** 10, r: 8, p: 1 },
  });
  const form = (
    path: string,
    fields: Record<string, string>,
    headers: Record<string, string> = {},
  ) =>
    app.request(
      `${ORIGIN}${path}`,
      {
        method: "POST",
        headers: {
          "content-type": "application/x-www-form-urlencoded",
          origin: ORIGIN,
          ...headers,
        },
        body: new URLSearchParams(fields).toString(),
      },
      CONNECTION,
    );
  return {
    app,
    db: database.db,
    lines,
    form,
    wait: (seconds: number) => {
      time += seconds * 1000;
    },
    get: (path: string, cookie?: string) =>
      app.request(
        `${ORIGIN}${path}`,
        cookie ? { headers: { cookie } } : {},
        CONNECTION,
      ),
  };
}

type Harness = ReturnType<typeof setup>;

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
    expect(await home.text()).toContain("Bienvenue, Enoal.");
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
    expect(page).toContain(
      html(
        "Classement au 04/03/2026, sur les 28 jours jusqu'à la dernière séance",
      ),
    );
    expect(page).toContain("Silver 1 - 79 Points");
    for (const muscle of ["Abs", "Biceps", "Chest"]) {
      expect(page).toContain(`<span>${muscle}</span>`);
    }
    // Exercises sit inside the closed block of their muscle.
    expect(page).toContain("<details>");
    expect(page).not.toContain("<details open");
    // The best value sits under the exercise name, the rank on the right.
    expect(page).toMatch(
      /Bench press<span class="detail">80 kg<\/span><\/span><span class="value"><svg.*?<\/svg>Silver 1 - 80 Points/,
    );
    expect(page).toMatch(
      /Push-up<span class="detail">18 rép\.<\/span><\/span><span class="value"><svg.*?<\/svg>Bronze 2 - 97 Points/,
    );
    expect(page).toMatch(
      /Plank<span class="detail">1 min 15 s<\/span><\/span><span class="value"><svg.*?<\/svg>Bronze 3 - 86 Points/,
    );
    expect(page).toContain("55,7 kg");
  });

  // The `<li>` of one exercise, with its emblem.
  const lineOf = (page: string, exercise: string) =>
    new RegExp(`<li><span class="name">${exercise}<.*?</li>`).exec(page)?.[0] ??
    "";
  const dotsIn = (line: string) => (line.match(/class="dot"/g) ?? []).length;

  it("draws each rank as a disc in its colour with one dot per division", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const page = await (await h.get("/", cookie)).text();
    const bench = lineOf(page, "Bench press");
    expect(bench).toContain('fill="#a9b1ba"');
    expect(dotsIn(bench)).toBe(1);
    // Dark dots on a light disc, white on a dark one.
    expect(bench).toContain('fill="#1b1d20"');
    const push = lineOf(page, "Push-up");
    expect(push).toContain('fill="#a8693a"');
    expect(dotsIn(push)).toBe(2);
    expect(push).toContain('fill="#ffffff"');
    // The overall rank has the large disc.
    expect(page).toMatch(/class="overall".*?width="40"/);
  });

  it("uses the dots of the scale file instead of the number in the name", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h, false, new Map([["Silver 1", { color: "#f5c400", dots: 8 }]]));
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
    expect(page).toContain("<code>exercise-names.csv</code>");
    expect(page).not.toContain("Non classés");
  });

  it("keeps the exercises to check apart, after the muscles", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h, true);
    const page = await (await h.get("/", cookie)).text();
    const review = page.indexOf('<section class="review"><h2>À vérifier</h2>');
    expect(review).toBeGreaterThan(page.indexOf('<div class="muscles">'));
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

  it("says what is missing when the reference data is not loaded", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    const response = await h.get("/", cookie);
    expect(response.status).toBe(200);
    const page = await response.text();
    expect(page).toContain("ne sont pas encore chargées");
    expect(page).toContain(
      '<code class="command">pnpm rank reference &lt;dossier&gt;</code>',
    );
  });

  it("says what is missing when no set was imported", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    saveReferenceData(h.db, readReferenceFiles(EXAMPLES_DIR));
    const page = await (await h.get("/", cookie)).text();
    expect(page).toContain("Aucune séance importée");
    expect(page).toContain(
      '<code class="command">pnpm rank import &lt;fichier&gt;</code>',
    );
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
    // The overall chart comes twice (narrow and wide screens), then one per muscle.
    expect(page.match(/<svg class="chart"/g)).toHaveLength(3);
    expect(page).toContain(
      '<svg class="chart only-narrow" viewBox="0 0 360 200"',
    );
    expect(page).toContain(
      '<svg class="chart only-wide" viewBox="0 0 1000 260"',
    );
    for (const muscle of ["Abs", "Biceps", "Chest"]) {
      expect(page).toContain(`<h3>${muscle}</h3>`);
    }
    // Two session dates, from Bronze to Silver for the overall rank.
    expect(page).toMatch(
      /aria-label="Global : .* - \d+ Points, puis Silver 1 - 79 Points après 2 séances\."/,
    );
    // Rank names on the vertical axis, the first and last dates below.
    expect(page).toContain("Silver 1</text>");
    expect(page).toContain("02/03/2026");
    expect(page).toContain("04/03/2026");
  });

  it("puts every muscle chart on the same rungs", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    seed(h);
    const page = await (await h.get("/history", cookie)).text();
    const rungs = [...page.matchAll(/<h3>.*?<\/h3>(<svg.*?<\/svg>)/g)].map(
      (m) =>
        [...(m[1] ?? "").matchAll(/>([^<>]+ \d)<\/text>/g)]
          .map((t) => t[1])
          .join(","),
    );
    expect(rungs).toHaveLength(3);
    expect(rungs[0]).not.toBe("");
    expect(new Set(rungs).size).toBe(1);
  });

  it("is linked from the top bar, which marks the current page", async () => {
    const h = setup();
    const cookie = await loggedIn(h);
    const home = await (await h.get("/", cookie)).text();
    expect(home).toContain('<a href="/" aria-current="page">Classement</a>');
    expect(home).toContain('<a href="/history">Évolution</a>');
    const history = await (await h.get("/history", cookie)).text();
    expect(history).toContain('<a href="/">Classement</a>');
    expect(history).toContain(
      '<a href="/history" aria-current="page">Évolution</a>',
    );
    expect(history).toContain('action="/logout"');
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

  it("answers an unknown path with a French 404 page", async () => {
    const h = setup();
    const response = await h.get("/nothing-here");
    expect(response.status).toBe(404);
    expect(await response.text()).toContain(strings.notFound.message);
  });
});
