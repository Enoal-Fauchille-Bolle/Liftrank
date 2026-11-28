import { tryGetContext } from "hono/context-storage";
import { languageDetector, type LanguageVariables } from "hono/language";
import { en } from "./strings-en.ts";
import { fr } from "./strings.ts";

/** The languages of the interface. */
export type Language = "fr" | "en";

export const LANGUAGES: readonly Language[] = ["fr", "en"];

/** The choice of the « Langue » card; `auto` follows the browser. */
export type LanguageChoice = "auto" | Language;

/** In the order of the « Langue » card. */
export const LANGUAGE_CHOICES: readonly LanguageChoice[] = ["auto", "en", "fr"];

/** Set by the « Langue » card only; without it, the browser's languages decide. */
export const LANGUAGE_COOKIE = "liftrank_language";

/** For a browser that asks for neither French nor English. */
const FALLBACK: Language = "en";

/** Anything other than a known language reads as `auto`. */
export const parseLanguageChoice = (
  value: string | undefined,
): LanguageChoice => LANGUAGE_CHOICES.find((l) => l === value) ?? "auto";

/** The locale of the dates and numbers written in each language. */
const LOCALES: Record<Language, string> = { fr: "fr-FR", en: "en-GB" };

/** The French text with its literal types widened, so that every language fits it. */
type Widen<T> = T extends string
  ? string
  : T extends (...args: infer A) => infer R
    ? (...args: A) => Widen<R>
    : T extends object
      ? { readonly [K in keyof T]: Widen<T[K]> }
      : T;

export type Strings = Widen<typeof fr>;

const TEXTS: Record<Language, Strings> = { fr, en };

/**
 * Reads the cookie of the « Langue » card, then the languages the browser asks for, in
 * its order of preference. It writes no cookie of its own, so that « Auto »
 * keeps following the browser.
 */
export const detectLanguage = () =>
  languageDetector({
    order: ["cookie", "header"],
    lookupCookie: LANGUAGE_COOKIE,
    supportedLanguages: [...LANGUAGES],
    fallbackLanguage: FALLBACK,
    caches: false,
  });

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
export const text = (): Strings => TEXTS[language()];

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
