import { serve } from "@hono/node-server";
import { openDatabase, type OpenDatabase } from "../db/client.ts";
import { user } from "../db/schema.ts";
import { SecretBox, secretPathOf } from "../db/secret-box.ts";
import { createApp } from "./app.tsx";
import { PasswordTries } from "./auth/password-tries.ts";
import { ResetCode } from "./auth/reset-code.ts";
import { SetupCode } from "./auth/setup-code.ts";
import { LoginThrottle } from "./auth/throttle.ts";
import { ConfigError, readConfig } from "./config.ts";
import { loadExamples } from "./examples.ts";

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

let config;
try {
  config = readConfig(process.env);
} catch (error) {
  if (error instanceof ConfigError) fail(error.message);
  throw error;
}

let database: OpenDatabase;
try {
  database = openDatabase(config.dbPath);
} catch (error) {
  // A missing folder, missing rights or a file that is not SQLite: one line, no stack.
  fail(
    `Cannot open the database ${config.dbPath}: ${error instanceof Error ? error.message : String(error)}`,
  );
}
const { db } = database;

if (config.examples) {
  const result = loadExamples(db);
  console.log(
    `${new Date().toISOString()} ${
      result.loaded
        ? `examples loaded: ${String(result.exercises)} exercises, ${String(result.sets)} sets`
        : "examples skipped: the database already holds data"
    }`,
  );
}
const setupCode = new SetupCode();

let stopAnswers = () => Promise.resolve();
const app = createApp({
  db,
  onClose: (close) => {
    stopAnswers = close;
  },
  secretBox: new SecretBox(secretPathOf(config.dbPath)),
  setupCode,
  resetCode: new ResetCode(),
  throttle: new LoginThrottle(),
  passwordTries: new PasswordTries(),
});

const server = serve(
  { fetch: app.fetch, hostname: config.host, port: config.port },
  (info) => {
    console.log(
      `${new Date().toISOString()} listening on http://${info.address}:${String(info.port)} database=${config.dbPath}`,
    );
    // The code is only needed while the first account does not exist.
    if (db.select().from(user).get() === undefined) {
      console.log(
        `${new Date().toISOString()} setup_code ${setupCode.value} (valid until the server restarts, enter it on /setup)`,
      );
    }
  },
);

server.on("error", (error: Error) => {
  database.close();
  fail(
    `Cannot listen on ${config.host}:${String(config.port)}: ${error.message}`,
  );
});

// Stop accepting connections, save the answers being written, let running requests finish,
// then close the database.
function shutdown(signal: string): void {
  console.log(`${new Date().toISOString()} stopping on ${signal}`);
  const answersSaved = stopAnswers();
  server.close(() => {
    void answersSaved.finally(() => {
      database.close();
      process.exit(0);
    });
  });
}

process.on("SIGTERM", () => {
  shutdown("SIGTERM");
});
process.on("SIGINT", () => {
  shutdown("SIGINT");
});
