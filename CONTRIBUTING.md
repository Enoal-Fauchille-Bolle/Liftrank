# Contributing

Liftrank has a single maintainer. Bug reports and small fixes are welcome; for a larger change, open an issue first, so the idea can be agreed on before the work starts.

Everyone taking part follows the [code of conduct](CODE_OF_CONDUCT.md).

## Setup

- **Tools**: Node 24 and pnpm (the version is in `packageManager`, in `package.json`).
- **Install**: `pnpm install` installs the dependencies and the Git hooks (lefthook).
- **Run**: `pnpm dev` starts the web server and restarts it whenever a source file is saved. The files in `examples/` are enough to try it: load them on the Data page, or with `pnpm rank` as in [Command line](README.md#command-line).
- **Image**: `docker build -f deploy/Dockerfile -t liftrank:dev .` builds the image from the checkout. The `dev` tag keeps a local build from replacing the published one.

## Checks

- `pnpm check` runs the type check, eslint, prettier and the tests (vitest). The release workflow runs it too.
- Before each commit, a hook formats the staged files with prettier and lints them with eslint.

## Data

No workout data, body weight, export from a training app or database goes in the repository, nor in an issue or a pull request. A bug report uses the made-up files of `examples/`, or rows written for the case. A test uses the made-up files of `src/test-support/examples/`, or rows written in the test.

The repository ships no strength standards: the ones in use cannot be redistributed (see [ADR 3](docs/adr/0003-scale-and-standards-from-each-instance.md)), so each instance loads its own. A pull request that adds standards is not accepted. A freely reusable source of standards is welcome as an issue, with its link and its license.

## Ranking method

`src/ranking/` holds the calculation described in [Ranking method](docs/methods.md), as pure functions with no I/O (eslint enforces it). A change to what it computes changes every rank, so it starts with an issue. Once agreed, it gets a new method version and a new record in `docs/adr/`.

## Interface languages

Every text of the interface lives in `src/web/strings.ts` (French) and `src/web/strings-en.ts` (English). The French file sets the shape: the `Strings` type of `src/web/language.ts` is derived from it.

- **Change a text**: edit it in both files.
- **Add a text**: add it to `strings.ts` first. The type check in `pnpm check` then fails until `strings-en.ts` has it too.

## Screenshots

`examples/tools/make-screenshot.ts` takes the README pictures (`docs/images/screenshot-light.png`, `screenshot-dark.png`) and the repository's social preview on GitHub (`docs/images/social-preview.png`), from a server it starts on the files of `examples/`. Run it again after a visual change, from the repository root:

```bash
pnpm exec tsx examples/tools/make-screenshot.ts          # all three
pnpm exec tsx examples/tools/make-screenshot.ts readme   # the README pictures only
pnpm exec tsx examples/tools/make-screenshot.ts github   # the social preview only
```

It needs Firefox and an ffmpeg built with librsvg. The social preview is not read from the repository: after a change, upload it by hand under the repository's Settings → Social preview → Edit.

## Demo

`examples/tools/make-demo.ts` builds the demo: a frozen copy of the reading pages (Ranking, Progress, Sessions, Records and each exercise) on the files of `examples/`, as plain files. The workflow `.github/workflows/demo.yml` publishes it on GitHub Pages at each release tag. To look at it before a release, from the repository root:

```bash
pnpm exec tsx examples/tools/make-demo.ts --out dist/pages
python3 -m http.server -d dist/pages 8080   # then open http://localhost:8080/demo/
```

## Commits

- [Conventional Commits](https://www.conventionalcommits.org/), checked by commitlint in the `commit-msg` hook (`commitlint.config.mjs`): one lowercase line, with no body, no footer and no `!`.
- The release notes (`cliff.toml`) keep `feat`, `fix`, `perf`, `build(deps…)` and reverts. `feat(security)` and `fix(security)` go in a Security group at the top. `fix(ci)` and the other types are left out, so the type follows what someone running Liftrank would notice.

## AI assistance

Code, docs and issues written with an AI assistant follow the same rules as any other contribution:

- The author has read, understood and tested every line, and answers review questions about it.
- The pull request says which tool helped, and with what. One line is enough.

## Releases

1. Push a tag `vX.Y.Z`. The "Docker image" workflow (`.github/workflows/docker-publish.yml`) runs `pnpm check`, builds the image for `linux/amd64` and `linux/arm64`, pushes `ghcr.io/enoal-fauchille-bolle/liftrank` as `X.Y.Z` and `latest`, then creates a GitHub release. git-cliff writes its notes from the commits since the previous final tag.
2. To test first, push `vX.Y.Z-rc.N`: the image only gets the tag `X.Y.Z-rc.N`, and the GitHub release is marked as a pre-release.
