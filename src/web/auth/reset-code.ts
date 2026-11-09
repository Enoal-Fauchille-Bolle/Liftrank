import { codesMatch, generateCode } from "./setup-code.ts";

/** Lifetime of a reset code, counted from its creation; asking again never extends it. */
export const RESET_CODE_MINUTES = 10;

/** Wrong tries a code survives: the last one cancels it. */
export const RESET_CODE_TRIES = 5;

const MINUTE_MS = 60 * 1000;

/** What a typed code meets. `wrong` with no try left means this try cancelled it. */
export type ResetCheck =
  | { readonly status: "ok" }
  | { readonly status: "wrong"; readonly triesLeft: number }
  | { readonly status: "expired" | "cancelled" | "none" };

/** The answer to a press of the reset button. */
export interface ResetRequest {
  /** False when a valid code already existed: nothing new to print. */
  readonly created: boolean;
  readonly value: string;
  readonly expiresAt: Date;
}

interface Code {
  readonly value: string;
  readonly expiresAt: number;
  failures: number;
  state: "open" | "cancelled" | "used";
}

/**
 * The code that lets whoever reads the server logs choose a new password. One code at
 * a time, in memory, so a restart cancels it. A code that ended keeps its reason until
 * the next request, so the page can say whether it expired or was cancelled.
 */
export class ResetCode {
  private code: Code | undefined;
  private readonly now: () => number;
  private readonly generate: () => string;

  /** `now` returns milliseconds; tests replace it and the generator. */
  constructor(now: () => number = Date.now, generate = generateCode) {
    this.now = now;
    this.generate = generate;
  }

  request(): ResetRequest {
    const current = this.code;
    if (current?.state === "open" && this.now() < current.expiresAt) {
      return {
        created: false,
        value: current.value,
        expiresAt: new Date(current.expiresAt),
      };
    }
    const code: Code = {
      value: this.generate(),
      expiresAt: this.now() + RESET_CODE_MINUTES * MINUTE_MS,
      failures: 0,
      state: "open",
    };
    this.code = code;
    return {
      created: true,
      value: code.value,
      expiresAt: new Date(code.expiresAt),
    };
  }

  /** Checks a typed code. Only a wrong try at an open code counts against it. */
  check(input: string): ResetCheck {
    const code = this.code;
    if (code === undefined || code.state === "used") return { status: "none" };
    if (code.state === "cancelled") return { status: "cancelled" };
    if (this.now() >= code.expiresAt) return { status: "expired" };
    if (codesMatch(input, code.value)) return { status: "ok" };
    code.failures += 1;
    if (code.failures >= RESET_CODE_TRIES) code.state = "cancelled";
    return { status: "wrong", triesLeft: RESET_CODE_TRIES - code.failures };
  }

  /** Ends the code once the new password is saved. */
  consume(): void {
    if (this.code !== undefined) this.code.state = "used";
  }
}
