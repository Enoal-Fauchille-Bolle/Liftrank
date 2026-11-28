import { createContext } from "hono/jsx";
import type { LanguageChoice } from "./language.ts";

/** The colour theme a visitor picked; `system` follows the device setting. */
export type Theme = "system" | "light" | "dark";

export const THEMES: readonly Theme[] = ["system", "light", "dark"];
export const THEME_COOKIE = "liftrank_theme";

/** Anything other than a known theme reads as `system`. */
export const parseTheme = (value: string | undefined): Theme =>
  THEMES.find((t) => t === value) ?? "system";

/** What every page needs from the request: theme, language choice, and its own path. */
export interface PageInfo {
  readonly theme: Theme;
  readonly languageChoice: LanguageChoice;
  readonly path: string;
}

export const PageContext = createContext<PageInfo>({
  theme: "system",
  languageChoice: "auto",
  path: "/",
});
