import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

/** One font file the site serves, under `/static/fonts/<file>`. */
interface FontFile {
  readonly family: string;
  readonly weight: number;
  readonly file: string;
  readonly fontsourcePackage: string;
}

const families = [
  {
    family: "Barlow",
    fontsourcePackage: "@fontsource/barlow",
    prefix: "barlow",
    weights: [400, 500, 600],
  },
  {
    family: "Barlow Condensed",
    fontsourcePackage: "@fontsource/barlow-condensed",
    prefix: "barlow-condensed",
    weights: [600, 700, 800],
  },
] as const;

/** Latin only: it covers French, and each weight costs about 22 kB. */
export const FONT_FILES: readonly FontFile[] = families.flatMap((f) =>
  f.weights.map((weight) => ({
    family: f.family,
    weight,
    file: `${f.prefix}-latin-${String(weight)}-normal.woff2`,
    fontsourcePackage: f.fontsourcePackage,
  })),
);

/** The `@font-face` rules for every served file. */
export const FONT_FACES = FONT_FILES.map(
  (f) =>
    `@font-face { font-family: "${f.family}"; font-style: normal; font-weight: ${String(f.weight)}; font-display: swap; src: url("/static/fonts/${f.file}") format("woff2"); }`,
).join("\n");

/**
 * Reads the font files from their Fontsource packages. The packages only export their
 * CSS and their licence, so the folder is found from the licence file.
 */
export function loadFonts(): ReadonlyMap<string, Buffer> {
  const require = createRequire(import.meta.url);
  return new Map(
    FONT_FILES.map((f) => {
      const root = dirname(require.resolve(`${f.fontsourcePackage}/LICENSE`));
      return [f.file, readFileSync(join(root, "files", f.file))];
    }),
  );
}
