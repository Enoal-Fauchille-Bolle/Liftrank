# Hosting

Liftrank is one Node.js server and one SQLite file. It speaks plain HTTP; HTTPS is left to a reverse proxy.

## Settings

Settings are environment variables:

| Variable            | Default       | Meaning                                                                                                                                                        |
| ------------------- | ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `LIFTRANK_HOST`     | `127.0.0.1`   | Address to listen on. `127.0.0.1` accepts local connections only; `0.0.0.0` accepts every interface.                                                           |
| `LIFTRANK_PORT`     | `3000`        | Port to listen on.                                                                                                                                             |
| `LIFTRANK_DB`       | `liftrank.db` | SQLite file, relative to the folder the server starts from.                                                                                                    |
| `LIFTRANK_EXAMPLES` | unset         | `1` loads the invented files of `examples/` at start, to try the site, when the database holds no reference file and no set. Any other value stops the server. |

The image sets `LIFTRANK_HOST=0.0.0.0` and `LIFTRANK_DB=/data/liftrank.db`, and runs as the user `node` (uid 1000).

## Docker

The compose file of the [README](../README.md#with-docker), also in [`deploy/docker-compose.yml`](../deploy/docker-compose.yml), runs the image `ghcr.io/enoal-fauchille-bolle/liftrank`, built for `linux/amd64` and `linux/arm64`.

```bash
docker compose up -d
docker compose logs liftrank   # shows the setup code
```

The database lives in the `liftrank-data` volume. By default the port is bound to `127.0.0.1:3000`, for a reverse proxy on the same host. In a `.env` file next to the compose file, `LIFTRANK_BIND=0.0.0.0` opens it to the network and `LIFTRANK_PUBLISHED_PORT` changes the host port. The proxy rules are in [Reverse proxy and other clients](#reverse-proxy-and-other-clients).

## From source

Requires Git, Node 24 and pnpm.

```bash
git clone https://github.com/Enoal-Fauchille-Bolle/Liftrank.git
cd Liftrank
git checkout vX.Y.Z
pnpm install --frozen-lockfile
pnpm build
pnpm start
```

The server writes `liftrank.db` in the folder it starts from; `LIFTRANK_DB` changes it. It listens on `127.0.0.1:3000`. To keep it running after the machine restarts, start it from a service manager such as systemd.

## First visit

While no account exists, every start prints a setup code in the logs:

```
<ISO time> setup_code XXXX-XXXX-XXXX (valid until the server restarts, enter it on /setup)
```

The first-visit page asks for this code alone. Once the code is accepted, a second form asks for a username and a password of at least 15 characters, and the code is checked again when that form is sent. The code proves that the visitor can read the logs. A restart prints a new one, and so does erasing everything from the settings page, in the same format. A form left open across a restart asks for the code again. Once the account exists, `/setup` answers 404.

## Password reset

The link "Forgot your password?" on the login page leads to `/reset`, which takes three steps:

1. A button prints a reset code in the logs:

   ```
   <ISO time> reset_code XXXX-XXXX-XXXX (valid until <ISO time>, enter it on /reset)
   ```

   The code lasts 10 minutes from its creation. While it is valid, pressing again prints nothing and leaves the expiry unchanged; once it has expired, been used or been cancelled, the next press makes a new one.

2. The code alone. A wrong code shows the tries left, and the 5th wrong try cancels the code. An expired or cancelled code leads back to the button with the reason.
3. The new password, typed twice, under the same rules as the first visit. The page shows the username. The code is checked again when this form is sent.

A successful reset replaces the password, ends every session, clears the login throttle and logs the browser in. The code lives in memory, so a restart cancels it. `/reset` sends a logged-in visitor to the home page and, before the account exists, to `/setup`.

## Settings page

`/settings`, reached from the gear icon of the top bar, has ten cards, "Ranking" only once sets and reference data are imported. The cards described here:

- **Username**: the new name and the current password. The other sessions stay.
- **Password**: the current password, then the new one twice under the same rules as the first visit. The box "Log out the other devices", ticked by default, ends every session and logs the browser in again.
- **Logged-in devices**: one line per login that has not expired, this browser first, then the others by last use. Each line names the browser and the system read from the User-Agent, the login and expiry dates and the last use. A part the rules do not recognise reads "Unknown browser" or "unknown system", and the full User-Agent opens in a box on hover, focus or tap. Each other line has a "Log out" button, and "Log out the other devices" ends every login but this one. Neither asks for the current password.
- **Theme**: three tiles (device, light, dark), each with a small preview of the site in that theme. The device tile shows both, split along a diagonal.
- **Body weight**: the dated weights, newest first, and a form to add one (date and kg, today by default). Each row changes its weight or deletes it; its date stays fixed, so a weight moves to another day by deleting it and adding it again. A date already holding a weight, a date after today and a weight outside 1 to 500 kg or finer than a tenth are refused. The weights need no password. An alert at the top names the sessions no weight covers, with a button "Add a weight on this date" that puts the first of them in the add form. A weight stored before weights had dates gets an alert of its own, with a date field to give it one.
- **Access to the AI**: the provider of the assistant (Anthropic, OpenAI, or another one compatible with OpenAI's API, by its address) and its API key. The server itself contacts the provider, so it needs a way out to it. The key is saved encrypted, and only its last four characters are shown again. Another provider or address asks for a key again. Once the access is saved, the card also holds the model of new conversations, with a "Test" button that sends a small question without any data of the instance, the rates that estimate a price, and "Delete the key", which leaves the conversations readable. None of this asks for the current password.
- **Danger zone**, under both columns: one choice among four, then the current password. Each choice erases what the one before it erases, and more: "Erase the sessions" erases the sets, what is taken out of the ranking and the conversations with the assistant; "Erase the sessions and the body weights" adds every body weight, typed or imported; "Erase all the data" adds the reference data, so nothing ranks until its files are imported again; "Erase everything, account included" adds the account, every session and the access to the AI, prints a new setup code in the logs and opens `/setup`. No choice is ticked at first, and a refused password keeps the choice ticked. Nothing erased can be brought back.

A wrong current password shows the tries left. The 5th wrong one of a session, counted across the three forms, ends that session and shows the login page. The counts live in memory and never touch the login throttle. A new value that breaks the rules, or a danger zone form sent without a choice, is refused before the current password is checked, and costs no try.

## Sessions and login throttle

A login lasts 7 days. After 5 failed logins in a row, the next attempts must wait 60 seconds, then 300, then 900 (the maximum). The counter is global, kept in memory, and reset by a successful login or a restart. Each attempt counts as a failure before its password is checked, so logins sent together get no more checks than logins sent one after another.

Each password check uses about 128 MiB of memory (`scrypt`). Checks run one at a time, so they need about 128 MiB on top of the server's own use. Logins sent together wait in line, and the login throttle keeps that line to five checks at most.

## Logs and Fail2Ban

Security events are one line each:

```
<ISO time> <event> remote=<socket address> forwarded="<X-Forwarded-For as JSON string>"
```

Events: `setup_code_invalid`, `setup_completed`, `login_throttled`, `login_failed`, `login_succeeded`, `reset_requested` (each press of the reset button), `reset_code_invalid` (each refused reset code), `reset_code_cancelled` (after the 5th wrong try), `reset_completed`, `account_username_changed`, `account_password_changed`, `account_password_invalid` (each wrong current password), `account_session_ended` (after the 5th), `data_erased choice=<workouts|bodyweights|data>`, `account_erased`, `account_device_logged_out`, `account_other_devices_logged_out`, `backup_downloaded`, `data_restored`, `assistant_access_saved`, `assistant_access_deleted`. Errors print `server_error "<message as JSON string>"`.

`remote` is the address of the connection and `forwarded` is the `X-Forwarded-For` header, both logged as received. Behind a reverse proxy, `remote` is the proxy and `forwarded` can be forged by the client unless the proxy overwrites it. A Fail2Ban filter has to match the field that the proxy sets reliably. The forwarded value is JSON-quoted, so a forged header cannot add fields to the line.

An instance open to the internet is expected to run Fail2Ban with the filter `deploy/fail2ban/filter.d/liftrank.conf`. The login throttle counts failures from everyone together, so on its own it lets one attacker keep the owner locked out, and Fail2Ban bans that attacker's address instead. The filter counts `login_failed`, `login_throttled`, `setup_code_invalid`, `reset_code_invalid` and `account_password_invalid`. Its `source` parameter picks the address to ban: `remote` (the default) when clients reach Liftrank directly, or `proxy` behind a reverse proxy, which reads the last entry of `forwarded`, the one the proxy wrote. `proxy` is safe only when the proxy appends the client address to `X-Forwarded-For` or replaces the header.

```ini
filter = liftrank[source=proxy]
```

The jail (log path, ban rules) is not in the repository yet.

## Reverse proxy and other clients

- `/healthz` answers `200` with `ok`, without a login, when the database file can be read, and `503` otherwise. Container probes and health checks use it.
- The session cookie gets the `Secure` flag when `X-Forwarded-Proto` says `https` (or, without that header, when the request itself uses HTTPS). The proxy has to send that header for HTTPS.
- Form submissions are accepted only from the same site. A browser does this automatically; a client such as `curl` has to send an `Origin` header that matches the address:

```sh
curl -H 'Origin: http://127.0.0.1:3000' -d 'username=...' http://127.0.0.1:3000/login
```

## Updating

1. Read the [release notes](https://github.com/Enoal-Fauchille-Bolle/Liftrank/releases) of every version after yours, up to the new one.
2. Download a backup (see [Backups](#backups)).
3. Install the new version, as it was installed:
   - **Docker Compose**: change the version in the `image` line of the compose file, then run `docker compose up -d`.
   - **From source**: in the checkout, run `git fetch --tags`, `git checkout vX.Y.Z`, `pnpm install --frozen-lockfile` and `pnpm build`, then restart the server.
4. Check that `/healthz` answers `ok`. If it does not, the log says why: see [Troubleshooting](troubleshooting.md).

The server brings the database up to date when it starts, so an update needs no step of its own.

## Backups

Everything lives in the SQLite file: sessions, reference data, body weights, what is taken out of the ranking, the conversations with the assistant, the account. Only the secret that decrypts the API key of the assistant is apart, in a file with the same name followed by `.key`, such as `liftrank.db.key`. Liftrank creates it with the first saved key. Two ways to copy it:

- **From the site**: "Download a backup" on the settings page gives a file with everything but the account and the API key. "Restore a backup", on the same page, replaces the current data with the file's and keeps the account and the API key of the instance.
- **The whole file**, account included: stop the server first, so the file is complete on its own. With Docker:

  ```bash
  docker compose stop
  docker compose cp liftrank:/data/liftrank.db ./liftrank-backup.db
  docker compose start
  ```

  To restore it, stop the server, copy the file back to `/data/liftrank.db` with `docker compose cp`, then start it again. The copied file keeps its owner, which has to be uid 1000, the user of the image.

  Without `liftrank.db.key`, everything works except the assistant, which asks for its API key again. Copying that file the same way avoids it, but whoever holds both files can read the key, so they are better kept apart.
