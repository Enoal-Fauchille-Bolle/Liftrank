# Project decisions

**2026-11-01 — Purpose.** Liftrank is a site anyone can adapt to gamify strength training. Each person hosts their own instance.

**2026-11-01 — First version scope.** Reference data, Hevy import, ranking and read views come first. Session management and phone entry follow the first version. The interface is mobile-first.

**2026-11-01 — Access.** The site includes a login page with one account. It ships with the web server, before the first page that reads or receives data.

**2026-11-01 — Language.** Code, documentation and commits are in English. The interface is in French, with its text grouped in a single file.

**2026-11-01 — Ranking method 1.5.** The TypeScript module must match the reference results exactly, with no tolerance. Pure functions in `src/ranking/` perform no I/O, and ESLint enforces it. The comparison data contains personal training data, so those tests stay out of the repository.

**2026-11-01 — Replaceable rank scale.** The scale is a data file that supports percentile and level bases. The default public scale is still to be chosen.

**2026-11-01 — Third-party standards.** Thresholds and level percentiles from Strength Level stay out of the repository until written permission, because its data licensing policy requires permission for reuse in another product.

**2026-11-01 — Tooling.** One package managed with pnpm, with Vitest, ESLint, Prettier, Lefthook and commitlint. Dependency build scripts stay blocked, and the Lefthook hooks are installed by the `prepare` script. Hooks run at commit time only. There is no continuous integration for now.

**2026-11-01 — TypeScript 6.0.** typescript-eslint 8.72 requires a TypeScript version below 6.1, so TypeScript 7 waits until it is supported.

**2026-11-02 — Added load on bodyweight exercises.** The ranking module receives the conversion of added load into equivalent repetitions as a parameter, because the conversion in use was reconstructed from a third-party calculator. Without it, a set without added load counts as repetitions plus RIR, and a set with added load stays unranked. Level percentiles and the scale ceiling are passed in as data too.
