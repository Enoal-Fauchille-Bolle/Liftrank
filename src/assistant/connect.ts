import type { AssistantAccess } from "../db/assistant-settings.ts";
import { AnthropicProvider } from "./anthropic.ts";
import { CompatibleProvider } from "./compatible.ts";
import { AssistantError } from "./errors.ts";
import { OpenAIProvider } from "./openai.ts";
import type { Provider } from "./provider.ts";

/** Throws an `AssistantError` when the access has no key and its provider needs one. */
export function connect(
  access: Pick<AssistantAccess, "provider" | "address" | "apiKey">,
): Provider {
  const { provider, address, apiKey } = access;
  if (provider === "compatible") {
    if (address === undefined) throw new AssistantError("unreachable");
    return new CompatibleProvider(address, apiKey);
  }
  if (apiKey === undefined) throw new AssistantError("key_refused");
  return provider === "anthropic"
    ? new AnthropicProvider(apiKey)
    : new OpenAIProvider(apiKey);
}
