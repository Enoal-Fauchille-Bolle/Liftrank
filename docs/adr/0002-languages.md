# 2. Languages of the project and of the interface

- **Date**: 2026-11-01
- **Status**: accepted

## Context

The interface was first French only. English was added on 2026-11-28.

## Decision

Code, documentation and commits are in English. The interface is in French and English, with one text file per language, `src/web/strings.ts` and `src/web/strings-en.ts`.

The language follows the browser by default ("Auto"), with English for a browser that asks for neither. A choice made in Settings is kept in a cookie for a year. Dates and numbers follow British English in English, so the day stays first in both languages, and weights stay in kilograms. Names from the reference files (muscles, exercises, ranks) stay as written.

## Rejected

- One language for the whole instance, kept in the database or set by the environment.
- The language in the address (`/en/…`).
- Translations of the reference names.
- American dates, which read 03/04 as March 4 where French reads 3 April.
- French as the fallback.
- A translation library such as i18next.

## Consequences

The type checker refuses an English file whose shape differs from the French one. An English page shows the muscles of a French catalog in French.
