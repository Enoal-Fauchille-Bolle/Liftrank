import { tryGetContext } from "hono/context-storage";
import type { LanguageVariables } from "hono/language";
import { strings as fr } from "./strings.ts";

/** The languages of the interface. */
export type Language = "fr";

export const LANGUAGES: readonly Language[] = ["fr"];

/** The locale of the dates and numbers written in each language. */
const LOCALES: Record<Language, string> = { fr: "fr-FR" };

const TEXTS: Record<Language, typeof fr> = { fr };

/**
 * The language of the request being answered. Only unit tests run outside a request,
 * and they read French, the language of `strings.ts`.
 */
export function language(): Language {
  const detected = tryGetContext<{ Variables: LanguageVariables }>()?.var
    .language;
  return LANGUAGES.find((l) => l === detected) ?? "fr";
}

/** Every text shown to the visitor, in their language. */
export const text = (): typeof fr => TEXTS[language()];

/**
 * A date or number format in the visitor's language, built once per language:
 * `const kg = localized((locale) => new Intl.NumberFormat(locale))`, then `kg().format(68.5)`.
 */
export function localized<T>(make: (locale: string) => T): () => T {
  const built = new Map<Language, T>();
  return () => {
    const lang = language();
    let format = built.get(lang);
    if (format === undefined) {
      format = make(LOCALES[lang]);
      built.set(lang, format);
    }
    return format;
  };
}
