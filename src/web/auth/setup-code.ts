import { createHash, randomInt, timingSafeEqual } from "node:crypto";

// No 0, O, 1, I or L: the code is read from a log and typed by hand.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const GROUPS = 3;
const GROUP_LENGTH = 4;

/** Three groups of four characters, such as `ABCD-EFGH-JKMN`. */
export function generateCode(): string {
  const groups: string[] = [];
  for (let g = 0; g < GROUPS; g++) {
    let group = "";
    for (let i = 0; i < GROUP_LENGTH; i++) {
      group += ALPHABET.charAt(randomInt(ALPHABET.length));
    }
    groups.push(group);
  }
  return groups.join("-");
}

const digest = (text: string) => createHash("sha256").update(text).digest();

/** Case, spaces and the dashes are ignored when comparing. */
export function codesMatch(input: string, code: string): boolean {
  const clean = (text: string) => text.replace(/[\s-]/g, "").toUpperCase();
  // Same-length digests keep `timingSafeEqual` valid whatever the input length.
  return timingSafeEqual(digest(clean(input)), digest(clean(code)));
}

/**
 * The code that proves the person at the first-visit page also controls the server,
 * because it is only printed in the logs. It lives in memory: a restart makes a new one.
 */
export class SetupCode {
  private code: string;

  constructor(value: string = generateCode()) {
    this.code = value;
  }

  get value(): string {
    return this.code;
  }

  /** Makes a new code, such as after the account is erased: the old one may be in old logs. */
  renew(): string {
    this.code = generateCode();
    return this.code;
  }

  matches(input: string): boolean {
    return codesMatch(input, this.value);
  }
}
