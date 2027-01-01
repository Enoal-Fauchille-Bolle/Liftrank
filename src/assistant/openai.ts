// GPT, through OpenAI's Responses API. OpenAI is asked to keep nothing.
import OpenAI from "openai";
import { toResponseInputItems } from "openai/lib/responses/ResponseInputItems";
import {
  AssistantError,
  checkJson,
  fromFailure,
  stoppedBy,
  toAssistantError,
} from "./errors.ts";
import { parseInput } from "./parse-input.ts";
import type {
  Answer,
  Model,
  Provider,
  Question,
  Step,
  ToolResult,
} from "./provider.ts";

/** The list mixes every product and does not say which can hold a conversation. */
const CONVERSES = /^(gpt-|chatgpt-|o\d)/;
const OTHER_USE = /audio|image|instruct|realtime|transcribe|tts/;

export class OpenAIProvider implements Provider {
  readonly #client: OpenAI;

  constructor(apiKey: string, address = "https://api.openai.com/v1") {
    // Everything is given, so that nothing comes from the server's environment.
    this.#client = new OpenAI({
      apiKey,
      adminAPIKey: null,
      organization: null,
      project: null,
      baseURL: address,
      logLevel: "off",
    });
  }

  /** The newest first. */
  async listModels(signal: AbortSignal): Promise<Model[]> {
    try {
      const { data: page, response } = await this.#client.models
        .list({ signal })
        .withResponse();
      checkJson(response);
      return page.data
        .filter(({ id }) => CONVERSES.test(id) && !OTHER_USE.test(id))
        .sort((a, b) => b.created - a.created)
        .map(({ id }) => ({ id }));
    } catch (error) {
      throw toAssistantError(error, signal);
    }
  }

  startAnswer(question: Question): Answer {
    return new OpenAIAnswer(this.#client, question);
  }
}

class OpenAIAnswer implements Answer {
  readonly #client: OpenAI;
  readonly #question: Question;
  #input: OpenAI.Responses.ResponseInputItem[];

  constructor(client: OpenAI, question: Question) {
    this.#client = client;
    this.#question = question;
    this.#input = question.turns.map((turn) => ({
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
    const input = [
      ...this.#input,
      ...results.map((result) => ({
        type: "function_call_output" as const,
        call_id: result.id,
        output: result.text,
      })),
    ];

    let text = "";
    let response: OpenAI.Responses.Response | undefined;
    try {
      const stream = await this.#client.responses.create(
        {
          model: this.#question.model,
          instructions: this.#question.instructions,
          input,
          tools: this.#question.tools.map((tool) => ({
            type: "function",
            name: tool.name,
            description: tool.description,
            parameters: tool.input,
            strict: false,
          })),
          ...(last ? { tool_choice: "none" } : {}),
          store: false,
          stream: true,
        },
        { signal },
      );
      for await (const event of stream) {
        switch (event.type) {
          case "response.output_text.delta":
          case "response.refusal.delta":
            text += event.delta;
            onText(event.delta);
            break;
          case "response.completed":
          case "response.incomplete":
            response = event.response;
            break;
          case "response.failed":
            throw fromFailure({
              codes: [event.response.error?.code, event.response.error?.type],
              message: event.response.error?.message ?? "",
            });
        }
      }
    } catch (error) {
      throw toAssistantError(error, signal);
    }
    if (signal.aborted) throw stoppedBy(signal);
    if (response === undefined) throw new AssistantError("unreadable");

    const { output, usage, incomplete_details: incomplete } = response;
    // The reasoning has to come back with the results, as nothing is kept over there.
    this.#input = [...input, ...toResponseInputItems(output)];

    return {
      text,
      calls:
        response.status === "completed"
          ? output
              .filter((item) => item.type === "function_call")
              .map((item) => ({
                id: item.call_id,
                name: item.name,
                input: parseInput(item.arguments),
              }))
          : [],
      ...(usage === undefined
        ? {}
        : {
            usage: { input: usage.input_tokens, output: usage.output_tokens },
          }),
      ...(response.status === "completed"
        ? {}
        : {
            cut: incomplete?.reason === "content_filter" ? "refusal" : "length",
          }),
    };
  }
}
