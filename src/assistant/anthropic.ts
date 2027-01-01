// Claude, through Anthropic's Messages API.
import Anthropic from "@anthropic-ai/sdk";
import { checkJson, toAssistantError } from "./errors.ts";
import type {
  Answer,
  Model,
  Provider,
  Question,
  Step,
  ToolResult,
} from "./provider.ts";

/** The API requires a limit. It counts the reasoning, so it leaves room for both. */
const MAX_TOKENS = 16_000;

export class AnthropicProvider implements Provider {
  readonly #client: Anthropic;

  constructor(apiKey: string, address = "https://api.anthropic.com") {
    // Everything is given, so that nothing comes from the server's environment.
    this.#client = new Anthropic({
      apiKey,
      baseURL: address,
      logLevel: "off",
    });
  }

  async listModels(signal: AbortSignal): Promise<Model[]> {
    try {
      const { data: page, response } = await this.#client.models
        .list({ limit: 1000 }, { signal })
        .withResponse();
      checkJson(response);
      return page.data
        .filter((model) => model.lifecycle !== "retired")
        .map(({ id, display_name: name, max_input_tokens: context }) => ({
          id,
          name,
          ...(typeof context === "number" && context > 0 ? { context } : {}),
        }));
    } catch (error) {
      throw toAssistantError(error, signal);
    }
  }

  startAnswer(question: Question): Answer {
    return new AnthropicAnswer(this.#client, question);
  }
}

class AnthropicAnswer implements Answer {
  readonly #client: Anthropic;
  readonly #question: Question;
  #messages: Anthropic.MessageParam[];

  constructor(client: Anthropic, question: Question) {
    this.#client = client;
    this.#question = question;
    this.#messages = question.turns.map((turn) => ({
      role: turn.role,
      content: turn.text,
    }));
  }

  async step(
    results: readonly ToolResult[],
    onText: (text: string) => void,
    signal: AbortSignal,
    last = false,
  ): Promise<Step> {
    const messages = [...this.#messages];
    if (results.length > 0) {
      messages.push({
        role: "user",
        content: results.map((result) => ({
          type: "tool_result",
          tool_use_id: result.id,
          content: result.text,
          is_error: result.failed ?? false,
        })),
      });
    }

    let message: Anthropic.Message;
    try {
      const stream = this.#client.messages.stream(
        {
          model: this.#question.model,
          max_tokens: MAX_TOKENS,
          system: this.#question.instructions,
          messages,
          tools: this.#question.tools.map((tool) => ({
            name: tool.name,
            description: tool.description,
            input_schema: tool.input,
          })),
          // The tools stay listed, as the messages before hold their calls.
          ...(last ? { tool_choice: { type: "none" } } : {}),
        },
        { signal },
      );
      stream.on("text", (text) => {
        onText(text);
      });
      message = await stream.finalMessage();
    } catch (error) {
      throw toAssistantError(error, signal);
    }

    // The reasoning blocks have to come back untouched with the results.
    this.#messages = [
      ...messages,
      { role: "assistant", content: message.content },
    ];

    const { usage, stop_reason: stop } = message;
    return {
      text: message.content
        .filter((block) => block.type === "text")
        .map((block) => block.text)
        .join(""),
      // A call cut short by the length limit has an incomplete input.
      calls:
        stop === "tool_use"
          ? message.content
              .filter((block) => block.type === "tool_use")
              .map(({ id, name, input }) => ({ id, name, input }))
          : [],
      usage: {
        input:
          usage.input_tokens +
          (usage.cache_creation_input_tokens ?? 0) +
          (usage.cache_read_input_tokens ?? 0),
        output: usage.output_tokens,
      },
      ...(stop === "max_tokens" || stop === "model_context_window_exceeded"
        ? { cut: "length" }
        : stop === "refusal"
          ? { cut: "refusal" }
          : {}),
    };
  }
}
