// What the assistant needs from an AI provider, whichever one the user picked.

export interface Model {
  /** What the provider calls it in a request. */
  readonly id: string;
  /** Written for people, when the provider gives one. */
  readonly name?: string;
  /** The most tokens it takes, when the provider says it. */
  readonly context?: number;
}

/** A past message of the conversation. Its text is never empty. */
export interface Turn {
  readonly role: "user" | "assistant";
  readonly text: string;
}

/** Something the AI may ask the app for. */
export interface Tool {
  readonly name: string;
  readonly description: string;
  /** JSON schema of an object. */
  readonly input: { readonly type: "object"; readonly [key: string]: unknown };
}

export interface ToolCall {
  readonly id: string;
  readonly name: string;
  /** Written by the AI, so to be checked. Undefined when it is not JSON. */
  readonly input: unknown;
}

export interface ToolResult {
  /** The id of the call it answers. */
  readonly id: string;
  readonly text: string;
  readonly failed?: boolean;
}

export interface Question {
  readonly model: string;
  readonly instructions: string;
  /** The conversation, ending with the message to answer. */
  readonly turns: readonly Turn[];
  readonly tools: readonly Tool[];
}

/** In tokens, the unit providers bill. */
export interface Usage {
  readonly input: number;
  readonly output: number;
  /** In dollars, from the few providers that give it. */
  readonly cost?: number;
}

export interface Step {
  readonly text: string;
  /** When there are any, the AI waits for their results to go on. */
  readonly calls: readonly ToolCall[];
  /** Absent when the provider does not say. */
  readonly usage?: Usage;
  /** Why the text ends early: too long, or refused by the provider's own rules. */
  readonly cut?: "length" | "refusal";
}

/**
 * One answer being written, in one step or several when the AI calls tools. It keeps
 * what the provider wants back between two steps, such as its reasoning.
 */
export interface Answer {
  /**
   * The first step takes no result, each next one the results of all the calls of the
   * step before. `onText` receives the text as it is written. With `last`, the AI is
   * told to call nothing more, which a provider may ignore. Throws an `AssistantError`.
   */
  step(
    results: readonly ToolResult[],
    onText: (text: string) => void,
    signal: AbortSignal,
    last?: boolean,
  ): Promise<Step>;
}

export interface Provider {
  /** The models the key gives access to. Throws an `AssistantError`. */
  listModels(signal: AbortSignal): Promise<Model[]>;
  startAnswer(question: Question): Answer;
}
