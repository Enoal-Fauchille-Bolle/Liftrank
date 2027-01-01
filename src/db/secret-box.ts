import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  randomUUID,
} from "node:crypto";
import { readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";

const SECRET_BYTES = 32;
const NONCE_BYTES = 12;
const TAG_BYTES = 16;

/** Where the secret of the database at `dbPath` is kept. */
export const secretPathOf = (dbPath: string) => `${dbPath}.key`;

/**
 * Encrypts what the database must not hold in clear, with a secret kept in a file of its
 * own, so a copy of the database alone reveals nothing. The file is created by the first
 * `seal`. Without a path, for a database in memory, the secret stays in memory too.
 */
export class SecretBox {
  readonly #path: string | undefined;
  #secret: Buffer | undefined;

  constructor(path?: string) {
    this.#path = path;
  }

  seal(text: string): Buffer {
    const nonce = randomBytes(NONCE_BYTES);
    const cipher = createCipheriv(
      "aes-256-gcm",
      this.#read() ?? this.#create(),
      nonce,
      { authTagLength: TAG_BYTES },
    );
    const sealed = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
    return Buffer.concat([nonce, cipher.getAuthTag(), sealed]);
  }

  /** The text, or undefined when the secret is lost or is not the one it was sealed with. */
  open(sealed: Buffer): string | undefined {
    const secret = this.#read();
    if (secret === undefined || sealed.length < NONCE_BYTES + TAG_BYTES) {
      return undefined;
    }
    const tagEnd = NONCE_BYTES + TAG_BYTES;
    const decipher = createDecipheriv(
      "aes-256-gcm",
      secret,
      sealed.subarray(0, NONCE_BYTES),
      { authTagLength: TAG_BYTES },
    );
    decipher.setAuthTag(sealed.subarray(NONCE_BYTES, tagEnd));
    try {
      return Buffer.concat([
        decipher.update(sealed.subarray(tagEnd)),
        decipher.final(),
      ]).toString("utf8");
    } catch {
      return undefined;
    }
  }

  /** Undefined when there is none yet, or when the file does not hold a secret. */
  #read(): Buffer | undefined {
    if (this.#path === undefined) return this.#secret;
    let secret: Buffer;
    try {
      secret = readFileSync(this.#path);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
      throw error;
    }
    return secret.length === SECRET_BYTES ? secret : undefined;
  }

  #create(): Buffer {
    const secret = randomBytes(SECRET_BYTES);
    if (this.#path === undefined) {
      this.#secret = secret;
      return secret;
    }
    // Written aside then renamed, so a crash cannot leave half a secret.
    const draft = `${this.#path}.${randomUUID()}`;
    try {
      writeFileSync(draft, secret, { mode: 0o600, flag: "wx" });
      renameSync(draft, this.#path);
    } catch (error) {
      rmSync(draft, { force: true });
      throw error;
    }
    return secret;
  }
}
