# Troubleshooting

Most problems leave a line in the server log. With Docker, read it from the folder of the compose file:

```bash
docker compose logs liftrank
```

Without Docker, the log is the terminal that runs the server.

## The site does not answer

### "Connection refused", or the container keeps restarting

The server checks its settings and opens the database when it starts, and stops at the first problem. Nothing listens on the port any more, so the browser or the proxy reports a refused connection, and Docker restarts the container again and again. The last line of the log names the problem:

| Message in the log                                                                      | Cause and fix                                                                                                                                                                         |
| --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `LIFTRANK_PORT must be a whole number from 1 to 65535, got "…"`                         | The port is not a number in that range. See [Settings](hosting.md#settings).                                                                                                          |
| `LIFTRANK_DB is set but empty`                                                          | The variable exists with no value, often `LIFTRANK_DB=` left in a `.env` file. Give it a path or remove the line. An empty `LIFTRANK_HOST` gives `LIFTRANK_HOST is set but empty`.    |
| `LIFTRANK_EXAMPLES must be 1 or left unset, got "…"`                                    | Only `1` turns the examples on, so `true` or `yes` stop the server. Write `1`, or remove the line.                                                                                    |
| `Cannot open the database …: Cannot open database because the directory does not exist` | The folder of `LIFTRANK_DB` does not exist. The server creates the file, never its folder.                                                                                            |
| `Cannot open the database …: unable to open database file`                              | The server cannot write in the folder of `LIFTRANK_DB`. The image runs as the user `node` (uid 1000): a host folder mounted on `/data` instead of the volume needs `chown 1000:1000`. |
| `Cannot open the database …: file is not a database`                                    | `LIFTRANK_DB` names a file that is not an SQLite database. Check the path.                                                                                                            |
| `Cannot listen on 127.0.0.1:3000: listen EADDRINUSE: address already in use …`          | Another program uses the port. Pick another with `LIFTRANK_PORT`, or with Docker `LIFTRANK_PUBLISHED_PORT` (Docker reports that conflict itself, when the container starts).          |

After a fix, start the server again: `docker compose up -d`.

### "502 Bad Gateway" from the reverse proxy

The server runs (the log has a `listening on` line), but the proxy cannot reach it. By default the compose file publishes the port on the host's `127.0.0.1` only, and a proxy that runs in a container of its own cannot reach that address: inside a container, `127.0.0.1` is the container itself. Two ways out:

- **Same Docker network**: attach the proxy and `liftrank` to one Docker network, and point the proxy at `http://liftrank:3000`. The port then needs no publishing at all.
- **Publish on every interface**: `LIFTRANK_BIND=0.0.0.0` in `.env`, and point the proxy at the host's address. The port is then open to the network too, unless a firewall closes it.

A proxy installed on the host itself, outside Docker, reaches `127.0.0.1:3000` with the default settings.

## First visit and login

### "Wrong setup code."

Each start prints a new setup code and forgets the previous one. Read the last `setup_code` line of the log, not an older one.

### "Too many failed attempts. Try again in … min."

After 5 failed logins in a row, the next ones wait, up to 15 minutes. The count covers every visitor together, so failures from someone else lock the owner out too. A restart clears it. On an instance open to the internet, [Fail2Ban](hosting.md#logs-and-fail2ban) bans the address that fails instead.

### Forgotten password

"Forgot your password?" on the login page prints a reset code in the log: see [Password reset](hosting.md#password-reset).

## Examples

### The examples do not show

The log says `examples skipped: the database already holds data`. The examples load only into a database with no reference file and no set, so they never mix with real data. To try them, start with another `LIFTRANK_DB`, or with Docker another volume.

## Importing sessions

### "The file could not be imported. Nothing changed."

The line under it names the file and the reason. `unknown format, expected a Hevy export (column exercise_title) or a Liftrank CSV (columns date, exercise)` means the first line of the file has none of those columns: the file is another export, or was saved with another separator. The two formats are in [Your data](your-data.md#importing-sessions), their columns in [Data formats](data-formats.md#hevy-export).

### "Unknown exercises, left out of the ranking until a row of exercise-names.csv links them"

The sets are imported, but the names listed lead to no exercise of the catalog. "Link" beside each name, on the home page or under "To link" in "Exercise names" on the Data page, links it to an exercise picked by hand: see [Linking exercise names](your-data.md#linking-exercise-names). A row of `exercise-names.csv` does the same from a file. The sets are ranked once the name is linked.
