# Liftrank

Liftrank turns strength training into a ranked game. It reads workout data and gives every exercise, muscle group and the overall level a rank with points inside each division, so each session has a visible effect.

Each person hosts their own instance, protected by a single-account login page.

## Status

Early development. The repository holds the project tooling, the ranking method and its TypeScript module. The site does not exist yet.

## Planned first version

- **Reference data**: exercises, thresholds, rank scale, equipment, dated load rules and body weight.
- **Hevy import**: CSV import with deduplication. An unknown exercise is flagged for manual mapping.
- **Ranking**: the calculation described in [docs/methods.md](docs/methods.md).
- **Views**: ranks over time, latest records, exercise details and a rank calculator.

## After the first version

- **Session entry**: sets logged directly on the site, optimized for phones.
- **Other sources**: importers for other training apps, then a file that describes the columns of any CSV format.

## Development

Requires Node.js 24 or later and pnpm.

```sh
pnpm install
pnpm check
```

`pnpm install` also installs the Git hooks, which format and lint staged files and validate commit messages.

## Command line

Until the site exists, `pnpm rank` loads data into a SQLite file and prints the current ranking. The example files in `examples/` are enough to try it.

```sh
pnpm rank reference examples                  # load the reference files
pnpm rank import examples/hevy-workouts.csv   # import a Hevy export
pnpm rank show                                # print the current ranking
```

`--db <file>` chooses the SQLite file, `liftrank.db` by default.

## Documentation

- [Ranking method](docs/methods.md)
- [Data formats](docs/data-formats.md)
- [Project decisions](docs/decisions.md)

## Data and third-party standards

Workout data stays out of this repository. Strength Level has no public API and requires permission to copy its standards, so no threshold table is distributed here.
