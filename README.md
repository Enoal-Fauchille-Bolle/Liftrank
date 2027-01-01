<h1 align="center">Liftrank</h1>

<p align="center">A self-hosted strength-training tracker that ranks every exercise, muscle and the overall level</p>

<p align="center">
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/github/license/Enoal-Fauchille-Bolle/Liftrank?label=License"></a>
  <a href="https://github.com/Enoal-Fauchille-Bolle/Liftrank/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/Enoal-Fauchille-Bolle/Liftrank?label=Release"></a>
  <a href="https://github.com/Enoal-Fauchille-Bolle/Liftrank/pkgs/container/liftrank"><img alt="Docker image on GHCR" src="https://img.shields.io/badge/ghcr.io-image-blue?logo=docker&logoColor=white"></a>
</p>

<p align="center">
  <a href="https://enoal-fauchille-bolle.github.io/Liftrank/demo/">Demo</a> · <a href="docs/your-data.md">Your data</a> · <a href="docs/hosting.md">Hosting</a> · <a href="docs/troubleshooting.md">Troubleshooting</a> · <a href="CONTRIBUTING.md">Contributing</a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshot-dark.png">
  <img alt="The Ranking page on a desktop and the Progress page on a phone" src="docs/images/screenshot-light.png">
</picture>

Liftrank turns strength training into a ranked game. It reads workout files and gives each exercise, each muscle and the overall level a rank, with points inside each rank, so every session has a visible effect.

## Features

- **Ranks for everything**: each exercise, each muscle and the overall level get a rank on a scale of 25, from Iron 1 to Titan, with 100 points inside each rank. The scale is a file, so it can be replaced.
- **Progress**: the ranks over time, every muscle on one chart, and the overall rank by the date of the next session if it breaks no record.
- **Sessions and records**: a calendar of sessions with the points each one brought, and every record with the rank before and after it.
- **Calculator**: the rank a set would give today, and what each rank of an exercise takes.
- **AI assistant**, optional: answers questions about the training with charts and tables, and proposes changes that are saved only once approved. It needs an API key from Anthropic, OpenAI or a compatible provider, or a model at home.
- **Import**: Hevy CSV exports or a plain Liftrank CSV, one row per set. A file can overlap the previous one: only new or changed sets count. A name the reference files do not link to an exercise is listed and left out of the ranking until it is linked.
- **Out of the ranking**: a muscle, an exercise or a single set can be left out of the ranking without deleting it.
- **Export and backup**: a document of sessions, records and performances to save as PDF, and a backup file that restores everything but the account and the API key.
- **One account per instance**: created with a code printed in the server log, with a login throttle and a Fail2Ban filter for an instance open to the internet.
- **French or English, light or dark**: chosen in the settings, or taken from the browser and the device.

## Quick start

### With Docker

In an empty folder, save this as `docker-compose.yml`:

```yaml
# Liftrank: https://github.com/Enoal-Fauchille-Bolle/Liftrank
# Start:            docker compose up -d
# First setup code: docker compose logs liftrank
services:
  liftrank:
    image: ghcr.io/enoal-fauchille-bolle/liftrank:0.5.2
    restart: unless-stopped
    # To try Liftrank on the invented examples, in an empty database, uncomment:
    # environment:
    #   LIFTRANK_EXAMPLES: "1"
    ports:
      # Reachable from this machine only, for a reverse proxy on the same host.
      # LIFTRANK_BIND=0.0.0.0 in a .env file next to this file opens it to the network.
      - "${LIFTRANK_BIND:-127.0.0.1}:${LIFTRANK_PUBLISHED_PORT:-3000}:3000"
    volumes:
      # The database: sessions, reference data, body weights and the account.
      - liftrank-data:/data
    # The image has no curl or wget, so Node itself asks /healthz.
    healthcheck:
      test:
        - CMD
        - node
        - -e
        - "fetch('http://127.0.0.1:3000/healthz').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"
      interval: 30s
      timeout: 5s
      retries: 3
      start_period: 10s

volumes:
  liftrank-data:
```

Then run `docker compose up -d`, and `docker compose logs liftrank` to read the setup code, a line such as `setup_code M5KK-5ATD-FYQ8`. Open `http://127.0.0.1:3000`, enter the code, then choose a username and a password of at least 15 characters. This creates the only account of the instance.

The site then asks for the reference files and a workout export, on its Data page: see [Your data](docs/your-data.md). With `LIFTRANK_EXAMPLES` uncommented, invented examples are already loaded, enough to look around.

### Without Docker

Requires Node 24 and pnpm.

```bash
pnpm install
LIFTRANK_EXAMPLES=1 pnpm dev
```

Then open `http://127.0.0.1:3000` and enter the setup code that the terminal prints. The database is `liftrank.db`, in the folder the server starts from.

## Strength standards

A rank compares a performance with strength standards: for each exercise and body weight, the load, repetitions or time each level takes. The standards used to build Liftrank cannot be redistributed, so the repository ships none. `examples/thresholds.csv` holds made-up values, enough to try the site but not to rank real training. Each instance loads its own standards, in the format of [Data formats](docs/data-formats.md#thresholdscsv). A freely reusable source of standards is welcome as an issue, with its link and its license.

## Command line

`pnpm rank` loads the reference files and workout files from a terminal, as the Data page does, and prints the current ranking.

```sh
pnpm rank reference examples                  # load the reference files
pnpm rank import examples/hevy-workouts.csv   # import a Hevy export or a Liftrank CSV
pnpm rank show                                # print the current ranking
```

`--db <file>` chooses the SQLite file, `liftrank.db` by default.

## Documentation

- [Your data](docs/your-data.md): the reference files, strength standards, importing sessions, linking exercise names, editing by hand, getting files back.
- [Hosting](docs/hosting.md): settings, Docker, from source, the first visit, password reset, logs and Fail2Ban, reverse proxy, updates, backups.
- [Troubleshooting](docs/troubleshooting.md): what a message in the log means, and the usual fixes.
- [Ranking method](docs/methods.md) and [Data formats](docs/data-formats.md).
- [Architecture decision records](docs/adr/README.md).

## Development

`pnpm check` runs the types, lint, format and tests. Setup, commit rules and releases are in [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT, see [LICENSE](LICENSE).

The site serves the Barlow and Barlow Condensed fonts, from the `@fontsource/barlow` and `@fontsource/barlow-condensed` packages, under the SIL Open Font License 1.1.
