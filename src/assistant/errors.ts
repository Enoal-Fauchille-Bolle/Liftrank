// Every way a provider can fail, reduced to what the user can do about it.
import * as anthropic from "@anthropic-ai/sdk";
import * as openai from "openai";

export type AssistantErrorKind =
  | "key_refused"
  | "no_credit"
  | "unknown_model"
  | "too_many_requests"
  /** Nothing answers at the address, or the connection was lost. */
  | "unreachable"
  /** Something answers, but not what an AI provider would. */
  | "unreadable"
  /** The provider has a problem of its own. */
  | "provider_down"
  | "too_slow"
  /** The user stopped the answer. */
  | "stopped"
  /** Any other refusal: only the provider's own words explain it. */
  | "rejected";

const MAX_DETAIL = 300;

export class AssistantError extends Error {
  readonly kind: AssistantErrorKind;
  /** The provider's own words, for `rejected` only. */
  readonly detail: string | undefined;

  constructor(kind: AssistantErrorKind, detail?: string) {
    super(detail === undefined ? kind : `${kind}: ${detail}`);
    this.name = "AssistantError";
    this.kind = kind;
    this.detail = detail?.slice(0, MAX_DETAIL);
  }
}

/** What both libraries and the error events of a stream have in common. */
export interface ProviderFailure {
  readonly status?: number | undefined;
  /** The codes and types the provider gave, in any order. */
  readonly codes: readonly (string | null | undefined)[];
  readonly message: string;
}

const NO_CREDIT = /quota|credit|billing|spend_limit/;
const UNKNOWN_MODEL = /^(model_not_found|invalid_model|not_found_error)$/;

export function fromFailure(failure: ProviderFailure): AssistantError {
  const { status, message } = failure;
  const codes = failure.codes.filter((code) => typeof code === "string");
  const says = (pattern: RegExp) => codes.some((code) => pattern.test(code));

  // First, because providers also send it as 400, 403 or 429. Anthropic may give no
  // code for an empty balance, only this sentence.
  if (
    status === 402 ||
    says(NO_CREDIT) ||
    /credit balance is too low/i.test(message)
  ) {
    return new AssistantError("no_credit");
  }
  if (says(UNKNOWN_MODEL)) return new AssistantError("unknown_model");
  if (
    status === 401 ||
    status === 403 ||
    says(/^(authentication_error|permission_error|invalid_api_key)$/)
  ) {
    return new AssistantError("key_refused");
  }
  if (status === 429 || says(/^rate_limit/)) {
    return new AssistantError("too_many_requests");
  }
  if (
    status === undefined
      ? says(/^(overloaded_error|api_error|server_error|timeout_error)$/)
      : status >= 500
  ) {
    return new AssistantError("provider_down");
  }
  return new AssistantError("rejected", message);
}

/** Turns whatever a library threw into an `AssistantError`. */
export function toAssistantError(
  error: unknown,
  signal: AbortSignal,
): AssistantError {
  if (error instanceof AssistantError) return error;
  if (signal.aborted) return stoppedBy(signal);
  if (
    error instanceof anthropic.APIConnectionTimeoutError ||
    error instanceof openai.APIConnectionTimeoutError
  ) {
    return new AssistantError("too_slow");
  }
  if (
    error instanceof anthropic.APIConnectionError ||
    error instanceof openai.APIConnectionError
  ) {
    return new AssistantError("unreachable");
  }
  if (error instanceof anthropic.APIError) {
    return fromFailure({
      status: error.status as number | undefined,
      codes: [error.errorCode, error.type],
      message: error.apiMessage ?? error.message,
    });
  }
  if (error instanceof openai.APIError) {
    // A 404 without a word from a provider comes from an address that is not one.
    if (error.status === 404 && error.error === undefined) {
      return new AssistantError("unreadable");
    }
    return fromFailure({
      status: error.status as number | undefined,
      // Some compatible providers write a number as the code.
      codes: [
        typeof error.code === "string" ? error.code : undefined,
        error.type,
        ...(error.status === 404 ? ["model_not_found"] : []),
      ],
      message: ownWords(error.error) ?? error.message,
    });
  }
  // `fetch` reports a connection lost in the middle of an answer this way.
  if (error instanceof TypeError && error.cause !== undefined) {
    return new AssistantError("unreachable");
  }
  return new AssistantError("unreadable");
}

/** The message of an error body, which the library repeats after the status. */
function ownWords(body: unknown): string | undefined {
  const { message } = (body ?? {}) as { message?: unknown };
  return typeof message === "string" ? message : undefined;
}

/** For a stream that ended because of the signal, which a library may not report. */
export function stoppedBy(signal: AbortSignal): AssistantError {
  const timedOut =
    signal.reason instanceof DOMException &&
    signal.reason.name === "TimeoutError";
  return new AssistantError(timedOut ? "too_slow" : "stopped");
}

/** The libraries take a web page for an empty list, so its kind is checked first. */
export function checkJson(response: Response): void {
  if (!response.headers.get("content-type")?.includes("json")) {
    throw new AssistantError("unreadable");
  }
}
