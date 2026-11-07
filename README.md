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

## Web server

The server shows a first-visit page, a login page and an empty home page behind the login. It speaks plain HTTP; HTTPS is left to a reverse proxy.

```sh
pnpm build
pnpm start
```

Settings are environment variables:

| Variable        | Default       | Meaning                                                                                              |
| --------------- | ------------- | ---------------------------------------------------------------------------------------------------- |
| `LIFTRANK_HOST` | `127.0.0.1`   | Address to listen on. `127.0.0.1` accepts local connections only; `0.0.0.0` accepts every interface. |
| `LIFTRANK_PORT` | `3000`        | Port to listen on.                                                                                   |
| `LIFTRANK_DB`   | `liftrank.db` | SQLite file, relative to the folder the server starts from.                                          |

### First visit

While no account exists, every start prints a setup code in the logs:

```
<ISO time> setup_code XXXX-XXXX-XXXX (valid until the server restarts, enter it on /setup)
```

The first-visit page asks for this code, a username and a password of at least 15 characters. The code proves that the visitor can read the logs. A restart prints a new one. Once the account exists, `/setup` answers 404.

### Sessions and login throttle

A login lasts 7 days. After 5 failed logins in a row, the next attempts must wait 60 seconds, then 300, then 900 (the maximum). The counter is global, kept in memory, and reset by a successful login or a restart.

Each password check uses about 128 MiB of memory (`scrypt`), so the server needs at least 256 MiB.

### Logs and Fail2Ban

Security events are one line each:

```
<ISO time> <event> remote=<socket address> forwarded="<X-Forwarded-For as JSON string>"
```

Events: `setup_code_invalid`, `setup_completed`, `login_throttled`, `login_failed`, `login_succeeded`. Errors print `server_error <message>`.

`remote` is the address of the connection and `forwarded` is the `X-Forwarded-For` header, both logged as received. Behind a reverse proxy, `remote` is the proxy and `forwarded` can be forged by the client unless the proxy overwrites it. A Fail2Ban filter has to match the field that the proxy sets reliably. The forwarded value is JSON-quoted, so a forged header cannot add fields to the line.

### Reverse proxy and other clients

- The session cookie gets the `Secure` flag when `X-Forwarded-Proto` says `https` (or, without that header, when the request itself uses HTTPS). The proxy has to send that header for HTTPS.
- Form submissions are accepted only from the same site. A browser does this automatically; a client such as `curl` has to send an `Origin` header that matches the address:

```sh
curl -H 'Origin: http://127.0.0.1:3000' -d 'username=...' http://127.0.0.1:3000/login
```

## Documentation

- [Ranking method](docs/methods.md)
- [Data formats](docs/data-formats.md)
- [Project decisions](docs/decisions.md)

## Data and third-party standards

Workout data stays out of this repository. Strength Level has no public API and requires permission to copy its standards, so no threshold table is distributed here.
