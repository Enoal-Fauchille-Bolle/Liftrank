export const DEFAULT_HOST = "127.0.0.1";
export const DEFAULT_PORT = 3000;
export const DEFAULT_DB = "liftrank.db";

export interface WebConfig {
  readonly host: string;
  readonly port: number;
  readonly dbPath: string;
  /** Load the bundled examples into an empty database at start. */
  readonly examples: boolean;
}

/** A setting has a value the server cannot use. */
export class ConfigError extends Error {}

const MAX_PORT = 65535;

function readPort(value: string | undefined): number {
  if (value === undefined) return DEFAULT_PORT;
  const port = /^\d+$/.test(value) ? Number(value) : NaN;
  if (!Number.isInteger(port) || port < 1 || port > MAX_PORT) {
    throw new ConfigError(
      `LIFTRANK_PORT must be a whole number from 1 to ${String(MAX_PORT)}, got "${value}"`,
    );
  }
  return port;
}

function readText(
  name: string,
  value: string | undefined,
  fallback: string,
): string {
  if (value === undefined) return fallback;
  if (value.trim() === "") throw new ConfigError(`${name} is set but empty`);
  return value;
}

function readExamples(value: string | undefined): boolean {
  if (value === undefined) return false;
  if (value !== "1") {
    throw new ConfigError(
      `LIFTRANK_EXAMPLES must be 1 or left unset, got "${value}"`,
    );
  }
  return true;
}

/** Reads the `LIFTRANK_*` settings; unset ones use the defaults. */
export function readConfig(
  env: Readonly<Record<string, string | undefined>>,
): WebConfig {
  return {
    host: readText("LIFTRANK_HOST", env["LIFTRANK_HOST"], DEFAULT_HOST),
    port: readPort(env["LIFTRANK_PORT"]),
    dbPath: readText("LIFTRANK_DB", env["LIFTRANK_DB"], DEFAULT_DB),
    examples: readExamples(env["LIFTRANK_EXAMPLES"]),
  };
}
