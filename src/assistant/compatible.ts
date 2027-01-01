// Any provider that speaks OpenAI's Chat Completions API: Mistral, OpenRouter, a model
// at home with Ollama. They differ in the details, so little is taken for granted.
import OpenAI from "openai";
import {
  AssistantError,
  checkJson,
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
  Usage,
} from "./provider.ts";

type MessageParam = OpenAI.Chat.Completions.ChatCompletionMessageParam;
type ChatBody = OpenAI.Chat.Completions.ChatCompletionCreateParamsStreaming;

export class CompatibleProvider implements Provider {
  readonly #client: OpenAI;

  constructor(address: string, apiKey?: string) {
    // Everything is given, so that nothing comes from the server's environment.
    this.#client = new OpenAI({
      apiKey: apiKey ?? "none",
      adminAPIKey: null,
      organization: null,
      project: null,
      baseURL: address,
      logLevel: "off",
      ...(apiKey === undefined
        ? { defaultHeaders: { Authorization: null } }
        : {}),
    });
  }

  async listModels(signal: AbortSignal): Promise<Model[]> {
    try {
      const { data: page, response } = await this.#client.models
        .list({ signal })
        .withResponse();
      checkJson(response);
      return page.data
        .filter(takesTools)
        .map((model) => ({ id: model.id, ...contextOf(model) }));
    } catch (error) {
      const failure = toAssistantError(error, signal);
      // No model was asked for: it is the list itself that is not there.
      throw failure.kind === "unknown_model"
        ? new AssistantError("unreadable")
        : failure;
    }
  }

  startAnswer(question: Question): Answer {
    return new CompatibleAnswer(this.#client, question);
  }
}

/** True when being asked for the tokens may be why the provider refused. */
function refusesCounts(error: unknown): boolean {
  if (!(error instanceof OpenAI.APIError)) return false;
  if (error.status !== 400 && error.status !== 422) return false;
  // Or it gives no reason that can be read.
  return (
    error.error === undefined ||
    /stream_options|include_usage/.test(
      `${error.message} ${String(error.param)}`,
    )
  );
}

/** OpenRouter says it. Most providers do not. */
function contextOf(model: OpenAI.Model): { context?: number } {
  const { context_length: context } = model as { context_length?: unknown };
  return Number.isInteger(context) && Number(context) > 0
    ? { context: Number(context) }
    : {};
}

/**
 * The price OpenRouter writes with the tokens, in dollars. With the user's own key at
 * another provider, it is only OpenRouter's fee: what that provider takes comes apart.
 */
function costOf(usage: OpenAI.CompletionUsage): { cost?: number } {
  const given = usage as {
    cost?: unknown;
    is_byok?: unknown;
    cost_details?: { upstream_inference_cost?: unknown } | null;
  };
  const upstream =
    given.is_byok === true ? given.cost_details?.upstream_inference_cost : 0;
  if (typeof given.cost !== "number" || typeof upstream !== "number") return {};
  const cost = given.cost + upstream;
  return Number.isFinite(cost) && cost >= 0 ? { cost } : {};
}

/** OpenRouter says what each model takes. Most providers do not: those are kept. */
function takesTools(model: OpenAI.Model): boolean {
  const { supported_parameters: parameters } = model as {
    supported_parameters?: unknown;
  };
  return !Array.isArray(parameters) || parameters.includes("tools");
}

const MESSAGE_FIELDS = new Set(["role", "content", "refusal", "tool_calls"]);
const CALL_FIELDS = new Set(["index", "id", "type", "function"]);

interface CallDraft {
  id: string;
  name: string;
  json: string;
  /** What the provider added to the call and may want back, such as a signature. */
  extras: Record<string, unknown>;
}

class CompatibleAnswer implements Answer {
  readonly #client: OpenAI;
  readonly #question: Question;
  #messages: MessageParam[];
  /** Whether the provider accepts to be asked for the tokens, once known. */
  #counts: boolean | undefined;

  constructor(client: OpenAI, question: Question) {
    this.#client = client;
    this.#question = question;
    this.#messages = [
      { role: "system", content: question.instructions },
      ...question.turns.map((turn) => ({
        role: turn.role,
        content: turn.text,
      })),
    ];
  }

  /**
   * Most providers count the tokens only when asked to. One that refuses to be asked is
   * asked the question alone.
   */
  async #open(body: ChatBody, signal: AbortSignal) {
    const create = (options: Partial<ChatBody>) =>
      this.#client.chat.completions.create({ ...body, ...options }, { signal });
    if (this.#counts === false) return create({});
    try {
      const stream = await create({ stream_options: { include_usage: true } });
      this.#counts = true;
      return stream;
    } catch (error) {
      if (this.#counts === true || !refusesCounts(error)) throw error;
      const stream = await create({});
      this.#counts = false;
      return stream;
    }
  }

  async step(
    results: readonly ToolResult[],
    onText: (text: string) => void,
    signal: AbortSignal,
    last = false,
  ): Promise<Step> {
    const messages: MessageParam[] = [
      ...this.#messages,
      ...results.map((result) => ({
        role: "tool" as const,
        tool_call_id: result.id,
        content: result.text,
      })),
    ];
    const { model, tools } = this.#question;

    let text = "";
    let finish: string | undefined;
    let usage: Usage | undefined;
    const drafts = new Map<number, CallDraft>();
    const extras: Record<string, unknown> = {};
    try {
      const stream = await this.#open(
        {
          model,
          messages,
          stream: true,
          // Some providers refuse an empty list.
          ...(tools.length === 0
            ? {}
            : {
                tools: tools.map((tool) => ({
                  type: "function",
                  function: {
                    name: tool.name,
                    description: tool.description,
                    parameters: tool.input,
                  },
                })),
                ...(last ? { tool_choice: "none" } : {}),
              }),
        },
        signal,
      );
      for await (const chunk of stream) {
        if (chunk.usage) {
          usage = {
            input: chunk.usage.prompt_tokens,
            output: chunk.usage.completion_tokens,
            ...costOf(chunk.usage),
          };
        }
        const choice = chunk.choices[0];
        if (choice === undefined) continue;
        finish = choice.finish_reason ?? finish;
        const { delta } = choice;
        for (const written of [delta.content, delta.refusal]) {
          if (!written) continue;
          text += written;
          onText(written);
        }
        for (const call of delta.tool_calls ?? []) collectCall(drafts, call);
        collectExtras(extras, delta, MESSAGE_FIELDS);
      }
    } catch (error) {
      throw toAssistantError(error, signal);
    }
    if (signal.aborted) throw stoppedBy(signal);
    if (finish === undefined) throw new AssistantError("unreadable");

    const calls = finish === "length" ? [] : [...drafts.values()];
    this.#messages = [
      ...messages,
      {
        ...extras,
        role: "assistant",
        content: text,
        ...(calls.length === 0
          ? {}
          : {
              tool_calls: calls.map((call) => ({
                ...call.extras,
                id: call.id,
                type: "function",
                function: { name: call.name, arguments: call.json },
              })),
            }),
      },
    ];

    return {
      text,
      calls: calls.map(({ id, name, json }) => ({
        id,
        name,
        input: parseInput(json),
      })),
      ...(usage === undefined ? {} : { usage }),
      ...(finish === "length"
        ? { cut: "length" }
        : finish === "content_filter"
          ? { cut: "refusal" }
          : {}),
    };
  }
}

/** A call arrives in pieces: its name first, then its input bit by bit. */
function collectCall(
  drafts: Map<number, CallDraft>,
  piece: OpenAI.Chat.Completions.ChatCompletionChunk.Choice.Delta.ToolCall,
): void {
  const { index, id, function: written } = piece;
  // Without an index, each piece that has an id is a whole call.
  const at = (index as number | undefined) ?? drafts.size;
  let draft = drafts.get(at);
  if (draft === undefined) {
    draft = {
      id: id ?? `call_${String(at)}`,
      name: written?.name ?? "",
      json: "",
      extras: {},
    };
    drafts.set(at, draft);
  }
  draft.json += written?.arguments ?? "";
  collectExtras(draft.extras, piece, CALL_FIELDS);
}

/** Providers put the reasoning in fields of their own, as text or as a list. */
function collectExtras(
  extras: Record<string, unknown>,
  piece: object,
  known: ReadonlySet<string>,
): void {
  for (const [name, value] of Object.entries(piece) as [string, unknown][]) {
    if (known.has(name) || value === null || value === undefined) continue;
    const before = extras[name];
    if (typeof value === "string" && typeof before === "string") {
      extras[name] = before + value;
    } else if (Array.isArray(value) && Array.isArray(before)) {
      extras[name] = [...(before as unknown[]), ...(value as unknown[])];
    } else {
      extras[name] = value;
    }
  }
}
