import { DEFAULT_MODELS } from "../assistant/default-models.ts";
import type {
  AssistantAccess,
  AssistantProvider,
  SavedAccess,
} from "../db/assistant-settings.ts";
import { ASSISTANT_PROVIDERS } from "../db/schema.ts";

/** What was typed, shown again when the form is refused. The key never is. */
export interface TypedAccess {
  readonly provider?: AssistantProvider | undefined;
  readonly address: string;
  readonly noKey: boolean;
}

export type AccessProblem =
  | { readonly field: "provider"; readonly reason: "missing" }
  | { readonly field: "address"; readonly reason: "invalid" }
  | { readonly field: "key"; readonly reason: "missing" | "invalid" };

export type AccessForm =
  | { readonly status: "ok"; readonly access: AssistantAccess }
  | {
      readonly status: "refused";
      readonly problem: AccessProblem;
      readonly typed: TypedAccess;
    };

/** A web address without what a base address cannot have, or undefined. */
export function parseAddress(typed: string): string | undefined {
  const url = URL.parse(typed.trim());
  if (url === null || !["http:", "https:"].includes(url.protocol)) return;
  if (url.username !== "" || url.password !== "") return;
  if (url.search !== "" || url.hash !== "") return;
  return url.href.replace(/\/+$/, "");
}

/** An empty key keeps the saved one, as long as it still goes to the same place. */
export function readAccessForm(
  fields: ReadonlyMap<string, string>,
  saved: SavedAccess | undefined,
): AccessForm {
  const provider = ASSISTANT_PROVIDERS.find(
    (name) => name === fields.get("provider"),
  );
  const compatible = provider === "compatible";
  const typed: TypedAccess = {
    provider,
    address: fields.get("address") ?? "",
    noKey: compatible && fields.get("no-key") === "on",
  };
  const refuse = (problem: AccessProblem): AccessForm => ({
    status: "refused",
    problem,
    typed,
  });

  if (provider === undefined) {
    return refuse({ field: "provider", reason: "missing" });
  }
  const address = compatible ? parseAddress(typed.address) : undefined;
  if (compatible && address === undefined) {
    return refuse({ field: "address", reason: "invalid" });
  }

  const samePlace = saved?.provider === provider && saved.address === address;
  let apiKey: string | undefined;
  if (!typed.noKey) {
    const key = (fields.get("key") ?? "").trim();
    apiKey = key !== "" ? key : samePlace ? saved.apiKey : undefined;
    if (apiKey === undefined)
      return refuse({ field: "key", reason: "missing" });
    // It travels in a header, which takes nothing else.
    if (!/^[\x21-\x7e]+$/.test(apiKey)) {
      return refuse({ field: "key", reason: "invalid" });
    }
  }
  const model = samePlace ? saved.model : DEFAULT_MODELS[provider];
  return {
    status: "ok",
    access: {
      provider,
      ...(address === undefined ? {} : { address }),
      ...(apiKey === undefined ? {} : { apiKey }),
      ...(model === undefined ? {} : { model }),
    },
  };
}

/** The last characters of a key, enough to recognise it; none of a very short one. */
export function keyEnd(key: string): string | undefined {
  return key.length < 12 ? undefined : key.slice(-4);
}
