import { getConnInfo } from "@hono/node-server/conninfo";
import { Hono, type Context } from "hono";
import type { JSX } from "hono/jsx/jsx-runtime";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { csrf } from "hono/csrf";
import { HTTPException } from "hono/http-exception";
import type { Db } from "../db/client.ts";
import { loadRankingData } from "../db/ranking-data.ts";
import { loadRankEmblems } from "../db/reference.ts";
import { profile, rankScale, user } from "../db/schema.ts";
import {
  latestSetDate,
  rankAt,
  rankHistory,
  type RankingData,
} from "../ranking/index.ts";
import {
  hashPassword,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  verifyPassword,
  type ScryptParams,
} from "./auth/password.ts";
import {
  createSession,
  deleteExpiredSessions,
  deleteSession,
  isSessionValid,
  SESSION_LIFETIME_DAYS,
} from "./auth/sessions.ts";
import type { SetupCode } from "./auth/setup-code.ts";
import type { LoginThrottle } from "./auth/throttle.ts";
import { loadFonts } from "./fonts.ts";
import { loadClientScript } from "./client-script.ts";
import { buildHistory, buildSessions, rankLadder } from "./history.ts";
import { HistoryPage, type HistoryView } from "./pages/history.tsx";
import { HomePage, type HomeRanking } from "./pages/home.tsx";
import { LoginPage } from "./pages/login.tsx";
import { MessagePage } from "./pages/message.tsx";
import {
  SetupAccountPage,
  SetupCodePage,
  type AccountField,
} from "./pages/setup.tsx";
import { strings } from "./strings.ts";
import { STYLE } from "./style.ts";
import { PageContext, parseTheme, THEME_COOKIE } from "./theme.ts";

export const SESSION_COOKIE = "liftrank_session";

export interface AppDeps {
  readonly db: Db;
  readonly setupCode: SetupCode;
  readonly throttle: LoginThrottle;
  /** Receives one line per security event, for the logs and Fail2Ban. */
  readonly log?: (line: string) => void;
  readonly now?: () => Date;
  /** Tests use cheap settings; the default is the real cost. */
  readonly passwordParams?: ScryptParams;
}

const pad = (n: number) => String(n).padStart(2, "0");
/** Local time, `YYYY-MM-DDTHH:MM`. */
const localMinute = (d: Date) =>
  `${String(d.getFullYear())}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

const field = (body: Record<string, unknown>, name: string): string => {
  const value = body[name];
  return typeof value === "string" ? value : "";
};

/** Renders a page with the theme from its cookie and its own path. */
function page(
  c: Context,
  node: JSX.Element,
  status?: ContentfulStatusCode,
  headers?: Record<string, string>,
) {
  const info = {
    theme: parseTheme(getCookie(c, THEME_COOKIE)),
    path: new URL(c.req.url).pathname,
  };
  return c.html(
    <PageContext.Provider value={info}>{node}</PageContext.Provider>,
    status,
    headers,
  );
}

/** Secure cookie only when the visitor used HTTPS, as the proxy or the address says. */
function usesHttps(c: Context): boolean {
  const forwarded = c.req
    .header("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();
  if (forwarded !== undefined && forwarded !== "") return forwarded === "https";
  return new URL(c.req.url).protocol === "https:";
}

export function createApp(deps: AppDeps): Hono {
  const { db, setupCode, throttle } = deps;
  const now = deps.now ?? (() => new Date());
  const write =
    deps.log ??
    ((line: string) => {
      console.log(line);
    });

  const account = () => db.select().from(user).get();

  // Ranks are computed on each visit, never stored (docs/decisions.md, 2026-11-03).
  const rankingData = ():
    | { readonly state: "ready"; readonly data: RankingData }
    | { readonly state: "no-reference" | "no-sets" } => {
    // `loadRankingData` throws without these two rows; check instead of catching.
    if (
      db.select().from(rankScale).get() === undefined ||
      db.select().from(profile).get() === undefined
    ) {
      return { state: "no-reference" };
    }
    const data = loadRankingData(db);
    return data.sets.length === 0
      ? { state: "no-sets" }
      : { state: "ready", data };
  };

  const ranking = (): HomeRanking => {
    const loaded = rankingData();
    if (loaded.state !== "ready") return loaded;
    return {
      state: "ready",
      snapshot: rankAt(loaded.data, latestSetDate(loaded.data)),
      emblems: loadRankEmblems(db),
      ladder: rankLadder(loaded.data.scale),
    };
  };

  const history = (): HistoryView => {
    const loaded = rankingData();
    if (loaded.state !== "ready") return loaded;
    const built = buildHistory(rankHistory(loaded.data), loaded.data.scale);
    return built === null
      ? { state: "no-sets" }
      : {
          state: "ready",
          history: built,
          sessions: buildSessions(loaded.data.sets, loaded.data.exercises),
          emblems: loadRankEmblems(db),
        };
  };

  // One line per event: both addresses are logged as seen, because only the person who
  // runs the server knows whether the proxy in front can be trusted.
  const log = (c: Context, event: string) => {
    const remote = getConnInfo(c).remote.address ?? "-";
    const forwarded = JSON.stringify(c.req.header("x-forwarded-for") ?? "-");
    write(
      `${now().toISOString()} ${event} remote=${remote} forwarded=${forwarded}`,
    );
  };

  const startSession = (c: Context) => {
    deleteExpiredSessions(db, now());
    setCookie(c, SESSION_COOKIE, createSession(db, now()), {
      httpOnly: true,
      sameSite: "Lax",
      secure: usesHttps(c),
      path: "/",
      maxAge: SESSION_LIFETIME_DAYS * 24 * 60 * 60,
    });
  };

  const isLoggedIn = (c: Context) => {
    const token = getCookie(c, SESSION_COOKIE);
    return token !== undefined && isSessionValid(db, token, now());
  };

  const fonts = loadFonts();
  const script = loadClientScript();
  const app = new Hono();

  // Refuses form posts that do not come from this site.
  app.use(csrf());

  app.get("/static/style.css", (c) =>
    c.body(STYLE, 200, { "Content-Type": "text/css; charset=UTF-8" }),
  );

  app.get("/static/chart.js", (c) =>
    c.body(script, 200, {
      "Content-Type": "text/javascript; charset=UTF-8",
    }),
  );

  // Only the listed files: the name never reaches the file system.
  app.get("/static/fonts/:file", (c) => {
    const font = fonts.get(c.req.param("file"));
    if (font === undefined) return c.notFound();
    return c.body(new Uint8Array(font), 200, {
      "Content-Type": "font/woff2",
      "Cache-Control": "public, max-age=604800",
    });
  });

  app.get("/", (c) => {
    const current = account();
    if (current === undefined) return c.redirect("/setup");
    if (!isLoggedIn(c)) return c.redirect("/login");
    return page(
      c,
      <HomePage username={current.username} ranking={ranking()} />,
    );
  });

  app.get("/history", (c) => {
    if (account() === undefined) return c.redirect("/setup");
    if (!isLoggedIn(c)) return c.redirect("/login");
    return page(c, <HistoryPage view={history()} />);
  });

  app.get("/setup", (c) => {
    if (account() !== undefined) return c.notFound();
    return page(c, <SetupCodePage />);
  });

  const refuseCode = (c: Context) => {
    log(c, "setup_code_invalid");
    return page(c, <SetupCodePage error={strings.setup.codeInvalid} />, 403);
  };

  // Step 1: the code alone. A valid code opens the account form, which carries it
  // along and is checked again when submitted.
  app.post("/setup", async (c) => {
    if (account() !== undefined) return c.notFound();
    const code = field(await c.req.parseBody(), "code");
    if (!setupCode.matches(code)) return refuseCode(c);
    return page(
      c,
      <SetupAccountPage code={code} minLength={PASSWORD_MIN_LENGTH} />,
    );
  });

  // Step 2: username and password.
  app.post("/setup/account", async (c) => {
    if (account() !== undefined) return c.notFound();
    const body = await c.req.parseBody();
    const code = field(body, "code");
    const username = field(body, "username").trim();
    const password = field(body, "password");
    const confirm = field(body, "confirm");
    const refuse = (error: string, errorField: AccountField) =>
      page(
        c,
        <SetupAccountPage
          code={code}
          minLength={PASSWORD_MIN_LENGTH}
          error={error}
          errorField={errorField}
          username={username}
        />,
        400,
      );

    if (!setupCode.matches(code)) return refuseCode(c);
    if (username === "")
      return refuse(strings.setup.usernameRequired, "username");
    // Characters, not UTF-16 units: an emoji counts once.
    const length = Array.from(password).length;
    if (length < PASSWORD_MIN_LENGTH) {
      return refuse(
        strings.setup.passwordTooShort(PASSWORD_MIN_LENGTH),
        "password",
      );
    }
    if (length > PASSWORD_MAX_LENGTH) {
      return refuse(
        strings.setup.passwordTooLong(PASSWORD_MAX_LENGTH),
        "password",
      );
    }
    if (password !== confirm) return refuse(strings.setup.mismatch, "confirm");

    const passwordHash = await hashPassword(password, deps.passwordParams);
    // The table holds one row: a second setup racing this one ends up here.
    const created = db
      .insert(user)
      .values({
        id: 1,
        username,
        passwordHash,
        createdAt: localMinute(now()),
      })
      .onConflictDoNothing()
      .run();
    if (created.changes === 0) return c.notFound();

    log(c, "setup_completed");
    startSession(c);
    return c.redirect("/", 303);
  });

  app.get("/login", (c) => {
    if (account() === undefined) return c.redirect("/setup");
    if (isLoggedIn(c)) return c.redirect("/");
    return page(c, <LoginPage />);
  });

  app.post("/login", async (c) => {
    const current = account();
    if (current === undefined) return c.redirect("/setup", 303);

    const wait = throttle.retryAfterSeconds();
    if (wait > 0) {
      log(c, "login_throttled");
      return page(c, <LoginPage error={strings.login.throttled(wait)} />, 429, {
        "Retry-After": String(wait),
      });
    }

    const body = await c.req.parseBody();
    const username = field(body, "username").trim();
    // The password is always checked, so the answer takes the same time whether or not
    // the username was right.
    const passwordOk = await verifyPassword(
      field(body, "password"),
      current.passwordHash,
    );
    const usernameOk =
      username.toLowerCase() === current.username.toLowerCase();

    if (!(passwordOk && usernameOk)) {
      throttle.recordFailure();
      log(c, "login_failed");
      return page(
        c,
        <LoginPage error={strings.login.invalid} invalid username={username} />,
        401,
      );
    }

    throttle.recordSuccess();
    log(c, "login_succeeded");
    startSession(c);
    return c.redirect("/", 303);
  });

  // The theme is a preference of the browser, so it needs no login.
  app.post("/theme", async (c) => {
    const body = await c.req.parseBody();
    const theme = parseTheme(field(body, "theme"));
    if (theme === "system") {
      deleteCookie(c, THEME_COOKIE, { path: "/" });
    } else {
      setCookie(c, THEME_COOKIE, theme, {
        httpOnly: true,
        sameSite: "Lax",
        secure: usesHttps(c),
        path: "/",
        maxAge: 365 * 24 * 60 * 60,
      });
    }
    // Back to the page of the form, never to another site ("//host" or "/\host").
    const back = field(body, "back");
    return c.redirect(/^\/(?![/\\])/.test(back) ? back : "/", 303);
  });

  app.post("/logout", (c) => {
    const token = getCookie(c, SESSION_COOKIE);
    if (token !== undefined) deleteSession(db, token);
    deleteCookie(c, SESSION_COOKIE, { path: "/" });
    return c.redirect("/login", 303);
  });

  app.notFound((c) =>
    page(
      c,
      <MessagePage
        code={404}
        title={strings.notFound.title}
        message={strings.notFound.message}
      />,
      404,
    ),
  );

  app.onError((error, c) => {
    // Errors raised on purpose, such as the 403 from the cross-site check.
    if (error instanceof HTTPException) return error.getResponse();
    write(`${now().toISOString()} server_error ${error.message}`);
    return page(
      c,
      <MessagePage
        code={500}
        title={strings.error.title}
        message={strings.error.message}
      />,
      500,
    );
  });

  return app;
}
