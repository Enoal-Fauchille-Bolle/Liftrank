/** Wrong current passwords a session survives on the account page: the last one ends it. */
export const PASSWORD_TRIES = 5;

/**
 * Counts the current-password checks of each session on the account page, so a stolen
 * session cannot guess the password, and nothing it does can slow down the owner's
 * other sessions or the login page. Kept in memory: a restart forgets the counts.
 *
 * A try is taken before the password is checked, so requests sent in parallel cannot
 * get more than `PASSWORD_TRIES` checks between them. A session that ran out keeps its
 * count, so requests still on their way cannot start a new one.
 */
export class PasswordTries {
  private readonly taken = new Map<string, number>();

  /**
   * Takes a try for this session token and returns the tries left after it: 0 means
   * this try is the last one. `undefined` when none was left.
   */
  take(token: string): number | undefined {
    const count = this.taken.get(token) ?? 0;
    if (count >= PASSWORD_TRIES) return undefined;
    this.taken.set(token, count + 1);
    return PASSWORD_TRIES - count - 1;
  }

  /** Forgets a session's tries after a right password. */
  clear(token: string): void {
    this.taken.delete(token);
  }
}
