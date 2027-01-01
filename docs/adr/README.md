# Architecture decision records

One file per lasting choice. A choice gets a record when reversing it means changing the ranking method, the database, the format of users' files, security, hosting, the licence, the purpose, the languages or the web architecture.

A new record takes the next number and has a date, a status and the sections Context, Decision, Rejected and Consequences. An accepted record is not rewritten: a new one replaces it, and the old status becomes "replaced by" with the new number.

| No. | Record                                                                                             | Status   |
| --- | -------------------------------------------------------------------------------------------------- | -------- |
| 1   | [One instance, one account](0001-one-instance-one-account.md)                                      | accepted |
| 2   | [Languages of the project and of the interface](0002-languages.md)                                 | accepted |
| 3   | [Rank scale and standards come from each instance](0003-scale-and-standards-from-each-instance.md) | accepted |
| 4   | [The ranking reproduces the reference results exactly](0004-exact-reproduction-of-the-ranking.md)  | accepted |
| 5   | [Ranks are computed on read](0005-ranks-computed-on-read.md)                                       | accepted |
| 6   | [Added load on bodyweight exercises is ranked](0006-added-load-on-bodyweight-exercises.md)         | accepted |
| 7   | [A RIR above 4 counts as 4 (method 1.6)](0007-rir-above-4-counts-as-4.md)                          | accepted |
| 8   | [Body weights are dated (method 1.7)](0008-dated-body-weights.md)                                  | accepted |
| 9   | [A muscle rank is the mean of its exercises](0009-muscle-rank-is-a-mean.md)                        | accepted |
| 10  | [Assisted exercises stay unranked](0010-assisted-exercises-unranked.md)                            | accepted |
| 11  | [Sets are taken out of the ranking, not deleted](0011-take-sets-out-instead-of-deleting.md)        | accepted |
| 12  | [SQLite with Drizzle ORM](0012-sqlite-with-drizzle.md)                                             | accepted |
| 13  | [Reference files and their validation](0013-reference-files-and-validation.md)                     | accepted |
| 14  | [One importer per source, one table of sets](0014-importers-and-stored-sets.md)                    | accepted |
| 15  | [Hand edits are kept and merged with later files](0015-hand-edits-and-merge.md)                    | accepted |
| 16  | [A backup is the SQLite file itself](0016-backup-and-restore.md)                                   | accepted |
| 17  | [Pages are rendered by the server](0017-server-rendered-pages.md)                                  | accepted |
| 18  | [Account, password and sessions](0018-account-password-and-sessions.md)                            | accepted |
| 19  | [Protection against password guessing](0019-protection-against-guessing.md)                        | accepted |
| 20  | [The server is set by environment variables](0020-server-settings.md)                              | accepted |
| 21  | [Docker image, releases and health check](0021-docker-image-and-releases.md)                       | accepted |
| 22  | [An AI assistant reads the data and proposes changes](0022-ai-assistant.md)                        | accepted |
