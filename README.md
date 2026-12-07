# Liftrank

Liftrank turns strength training into a ranked game. It reads workout data and gives every exercise, muscle group and the overall level a rank with points inside each division, so each session has a visible effect.

Each person hosts their own instance, protected by a single-account login page.

## Status

Early development. The repository holds the project tooling, the ranking method and its TypeScript module. The site does not exist yet.

## Planned first version

- **Reference data**: exercises, thresholds, rank scale, equipment, dated load rules and body weight.
- **Workout import**: Hevy CSV exports and a plain Liftrank CSV, one row per set, with deduplication. An unknown exercise is flagged for manual mapping.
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

`pnpm dev` starts the web server and restarts it whenever a source file is saved, with no build step.

## Command line

The site loads the reference files and workout files on its « Données » page. `pnpm rank` does the same from a terminal and prints the current ranking. The example files in `examples/` are enough to try it.

```sh
pnpm rank reference examples                  # load the reference files
pnpm rank import examples/hevy-workouts.csv   # import a Hevy export or a Liftrank CSV
pnpm rank show                                # print the current ranking
```

`--db <file>` chooses the SQLite file, `liftrank.db` by default.

## Web server

```sh
pnpm build
pnpm start
```

Then open http://127.0.0.1:3000. The terminal prints a setup code. Enter it on the first page, then choose a username and a password of at least 15 characters. This creates the only account of the instance.

Settings, logs, login protection and reverse proxy notes are in [docs/web-server.md](docs/web-server.md).

### Docker

```sh
docker compose -f deploy/docker-compose.yml up -d
docker compose -f deploy/docker-compose.yml logs liftrank   # shows the setup code
```

The port is reachable from the host only, for a reverse proxy on the same machine. In a `deploy/.env` file, `LIFTRANK_BIND=0.0.0.0` opens it to the network and `LIFTRANK_PUBLISHED_PORT` changes the host port (3000 by default). The database lives in the `liftrank-data` volume. The image is built from `deploy/Dockerfile` and runs as a non-root user.

## Documentation

- [Ranking method](docs/methods.md)
- [Data formats](docs/data-formats.md)
- [Web server](docs/web-server.md)
- [Project decisions](docs/decisions.md)

## Data and third-party standards

Workout data stays out of this repository. The strength standards used for ranking cannot be copied without their publisher's permission, so no threshold table is distributed here.
