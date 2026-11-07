/** Failures allowed with no wait. */
export const FREE_FAILURES = 5;

/** Wait in seconds after each further failure; the last one is the cap (15 minutes). */
export const DELAYS_SECONDS: readonly number[] = [60, 300, 900];

/**
 * Slows down password guessing. One account means one counter for the whole instance.
 * It lives in memory, so a restart resets it. The caller refuses a login while
 * `retryAfterSeconds()` is above zero, without checking the password.
 */
export class LoginThrottle {
  private failures = 0;
  private blockedUntil = 0;
  private readonly now: () => number;

  /** `now` returns milliseconds; tests replace it. */
  constructor(now: () => number = Date.now) {
    this.now = now;
  }

  /** Seconds to wait before the next attempt; 0 when an attempt is allowed. */
  retryAfterSeconds(): number {
    return Math.max(0, Math.ceil((this.blockedUntil - this.now()) / 1000));
  }

  recordFailure(): void {
    this.failures += 1;
    const step = this.failures - FREE_FAILURES;
    if (step < 0) return;
    const delay =
      DELAYS_SECONDS[Math.min(step, DELAYS_SECONDS.length - 1)] ?? 0;
    this.blockedUntil = this.now() + delay * 1000;
  }

  recordSuccess(): void {
    this.failures = 0;
    this.blockedUntil = 0;
  }
}
