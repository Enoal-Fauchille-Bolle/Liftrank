import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";

/** The browser scripts, each served at /static/<name>.js. */
export const CLIENT_SCRIPTS = [
  "chart",
  "calculator",
  "swap",
  "back",
  "import",
  "marks",
  "sets",
  "search",
  "export",
  "devices",
  "settings",
  "edit",
  "assistant",
  "reveal",
] as const;
export type ClientScript = (typeof CLIENT_SCRIPTS)[number];

/**
 * A browser script from `src/web/client`. A build compiles it next to the server.
 * Run from the sources (development, tests), the server compiles it at start with the
 * TypeScript compiler, a development dependency that a build never reaches.
 */
export function loadClientScript(name: ClientScript): string {
  const compiled = new URL(`./client/${name}.js`, import.meta.url);
  if (existsSync(compiled)) return readFileSync(compiled, "utf8");
  const ts = createRequire(import.meta.url)(
    "typescript",
  ) as typeof import("typescript");
  const source = readFileSync(new URL(`./client/${name}.ts`, import.meta.url));
  return ts.transpileModule(source.toString("utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2023,
    },
  }).outputText;
}
