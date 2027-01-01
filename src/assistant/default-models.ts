import type { AssistantProvider } from "../db/assistant-settings.ts";

/**
 * The balanced model of each provider, used until the user picks one. A compatible
 * provider has none, since each serves models of its own.
 */
export const DEFAULT_MODELS: Readonly<
  Record<AssistantProvider, string | undefined>
> = {
  anthropic: "claude-sonnet-5-6",
  openai: "gpt-6.2-sol",
  compatible: undefined,
};
