import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

/** `scrypt` cost settings. They are stored inside each hash, so they can change later. */
export interface ScryptParams {
  /** CPU and memory cost; a power of two. */
  readonly N: number;
  /** Block size. */
  readonly r: number;
  /** Parallelization. */
  readonly p: number;
}

// Minimum suggested by OWASP for scrypt (N=2^17, r=8, p=1), about 128 MiB per attempt.
export const DEFAULT_PARAMS: ScryptParams = { N: 2 ** 17, r: 8, p: 1 };

/** NIST SP 800-63B-4: 15 characters when the password is the only login factor. */
export const PASSWORD_MIN_LENGTH = 15;
export const PASSWORD_MAX_LENGTH = 128;

const SALT_BYTES = 16;
const KEY_BYTES = 64;
const FORMAT = "scrypt";

// Node refuses a derivation when 128 * N * r exceeds `maxmem` (32 MiB by default).
const maxmemFor = ({ N, r }: ScryptParams) => 256 * N * r;

function derive(
  password: string,
  salt: Buffer,
  keyBytes: number,
  params: ScryptParams,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(
      password.normalize("NFKC"),
      salt,
      keyBytes,
      { ...params, maxmem: maxmemFor(params) },
      (error, key) => {
        if (error) reject(error);
        else resolve(key);
      },
    );
  });
}

/** Returns `scrypt$N$r$p$salt$key` (salt and key in base64), ready to store. */
export async function hashPassword(
  password: string,
  params: ScryptParams = DEFAULT_PARAMS,
): Promise<string> {
  const salt = randomBytes(SALT_BYTES);
  const key = await derive(password, salt, KEY_BYTES, params);
  const { N, r, p } = params;
  return [
    FORMAT,
    N,
    r,
    p,
    salt.toString("base64"),
    key.toString("base64"),
  ].join("$");
}

/** Checks a password against a stored hash; a malformed hash never matches. */
export async function verifyPassword(
  password: string,
  stored: string,
): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== FORMAT) return false;
  const [, n, r, p, saltText, keyText] = parts as [
    string,
    string,
    string,
    string,
    string,
    string,
  ];
  const params = { N: Number(n), r: Number(r), p: Number(p) };
  const salt = Buffer.from(saltText, "base64");
  const expected = Buffer.from(keyText, "base64");
  if (expected.length === 0 || salt.length === 0) return false;

  let actual: Buffer;
  try {
    actual = await derive(password, salt, expected.length, params);
  } catch {
    // Invalid parameters in the stored string.
    return false;
  }
  return timingSafeEqual(actual, expected);
}
