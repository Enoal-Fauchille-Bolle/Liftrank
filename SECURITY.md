# Security policy

## Supported versions

Only the latest release receives security fixes. Check that a flaw is still present in it before reporting.

## Reporting a vulnerability

Report it privately through GitHub: open the repository's [Security tab](https://github.com/Enoal-Fauchille-Bolle/Liftrank/security), then **Report a vulnerability**. A public issue or pull request would show the flaw to everyone before a fix exists.

A useful report gives the version, the steps to reproduce, and what an attacker gains. Leave real workout data, body weights and passwords out of it.

## Scope

An instance makes four promises. A way around any of them is a vulnerability:

- **Behind the login**: without a login, only the login, first-visit and password reset pages, the style sheet, scripts, fonts, icons and `/healthz` are served. No rank, set, body weight or backup is.
- **Codes from the logs**: creating the account and resetting the password both need a code printed in the server logs, so only someone who can read them can do either.
- **Limited guessing**: the login throttle and the limit of five wrong current passwords per session, described in [Web server](docs/web-server.md#sessions-and-login-throttle), hold for every client.
- **Secrets stay on the server**: the password hash and the setup and reset codes never reach a browser.

Out of scope: a reverse proxy set up against [Web server](docs/web-server.md#reverse-proxy-and-other-clients), for example one that passes a client's `X-Forwarded-For` unchanged; the owner locked out by the global login throttle on an instance without Fail2Ban, a limit that page already describes; and attacks that already need access to the server, its logs or the database file.

## Response

The project is maintained in spare time, so a report gets an answer as soon as possible, with no fixed delay. A fix ships in a new release, followed by a GitHub security advisory that credits the reporter, unless they prefer otherwise.
