import { AssistantError } from "./errors.ts";
import type { Provider, Tool } from "./provider.ts";

const TOOL: Tool = {
  name: "check",
  description: "Checks that tools work. Takes nothing.",
  input: { type: "object", properties: {} },
};

/**
 * Sends a small question that holds no data of the user. `no_tools`: the model answers
 * but cannot call a tool, so it could read nothing. Throws an `AssistantError`.
 */
export async function tryModel(
  provider: Provider,
  model: string,
  signal: AbortSignal,
): Promise<"works" | "no_tools"> {
  const ask = (tools: readonly Tool[]) =>
    provider
      .startAnswer({
        model,
        instructions:
          "This is a connection test. Call the tool `check` once, without writing anything else. If you have no tool, answer OK.",
        turns: [{ role: "user", text: "Run the test." }],
        tools,
      })
      .step([], () => undefined, signal);
  try {
    const { calls } = await ask([TOOL]);
    return calls.length > 0 ? "works" : "no_tools";
  } catch (error) {
    // Some providers refuse the whole question when the model takes no tool.
    if (!(error instanceof AssistantError) || error.kind !== "rejected") {
      throw error;
    }
    try {
      await ask([]);
    } catch {
      throw error;
    }
    return "no_tools";
  }
}
