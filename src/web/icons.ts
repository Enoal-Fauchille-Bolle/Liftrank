import { readFileSync } from "node:fs";

/**
 * PNG copies of `/favicon.svg`, for browsers without SVG icons and for home-screen
 * shortcuts. They are committed; after a change of the plate, regenerate them from the
 * running site:
 *   curl -s localhost:3000/favicon.svg | rsvg-convert -w 32 -h 32 -o assets/icons/favicon-32.png
 *   curl -s localhost:3000/favicon.svg | rsvg-convert -w 180 -h 180 -o assets/icons/apple-touch-icon.png
 */
const ICON_FILES = {
  "/favicon-32.png": "favicon-32.png",
  "/apple-touch-icon.png": "apple-touch-icon.png",
} as const;

/** Each icon by its address. `src/web` and `dist/web` both sit two levels below `assets`. */
export function loadIcons(): ReadonlyMap<string, Buffer> {
  return new Map(
    Object.entries(ICON_FILES).map(([path, file]) => [
      path,
      readFileSync(new URL(`../../assets/icons/${file}`, import.meta.url)),
    ]),
  );
}
