// The answers being written. Each goes on without the page that asked for it, so it can be
// left, reopened or read on another device meanwhile.
import {
  addMessage,
  loadConversation,
  loadMessages,
  setConversationTitle,
  type MessagePart,
} from "../db/conversations.ts";
import type { Db } from "../db/client.ts";
import { AssistantError } from "./errors.ts";
import {
  answerInstructions,
  cleanTitle,
  titleQuestion,
  toTurns,
} from "./instructions.ts";
import type { Provider, Step } from "./provider.ts";

/** A model installed at home may be slow, but an answer does not last forever. */
const ANSWER_TIMEOUT_MS = 10 * 60_000;
const TITLE_TIMEOUT_MS = 60_000;

/** The answer first, then the title of a conversation that has none. */
export type Phase = "answer" | "title";

/** Why the last question has no answer, kept until it is asked again. */
export interface Failure {
  /** Undefined for a fault of the app itself. */
  readonly problem: AssistantError | undefined;
  /** What was written before. */
  readonly text: string;
}

interface Live {
  phase: Phase;
  text: string;
  /** True once the conversation is gone: nothing more is saved in it. */
  dropped: boolean;
  readonly controller: AbortController;
  readonly watchers: Set<() => void>;
  done: Promise<void>;
}

export interface AnswersDeps {
  readonly db: Db;
  /** Throws an `AssistantError` when the access to the AI is not complete. */
  readonly connect: () => {
    readonly provider: Provider;
    readonly model: string;
  };
  /** `YYYY-MM-DD`. */
  readonly today: () => string;
  /** Told of the faults that are not the provider's. */
  readonly onFault: (error: unknown) => void;
}

export class Answers {
  readonly #deps: AnswersDeps;
  readonly #live = new Map<number, Live>();
  readonly #failures = new Map<number, Failure>();
  readonly #running = new Set<Promise<void>>();

  constructor(deps: AnswersDeps) {
    this.#deps = deps;
  }

  /** What is being written in a conversation, if anything. */
  live(conversation: number): Pick<Live, "phase" | "text"> | undefined {
    return this.#live.get(conversation);
  }

  failure(conversation: number): Failure | undefined {
    return this.#failures.get(conversation);
  }

  /** Answers the last question. False when its answer is already being written. */
  start(conversation: number): boolean {
    const before = this.#live.get(conversation);
    if (before?.phase === "answer") return false;
    // A title still being written is asked again after this answer.
    before?.controller.abort();
    this.#failures.delete(conversation);
    const live: Live = {
      phase: "answer",
      text: "",
      dropped: false,
      controller: new AbortController(),
      // Whoever watched the title goes on with the answer.
      watchers: before?.watchers ?? new Set(),
      done: Promise.resolve(),
    };
    this.#live.set(conversation, live);
    const run = this.#run(conversation, live)
      .catch(this.#deps.onFault)
      .finally(() => {
        this.#running.delete(run);
        if (this.#live.get(conversation) === live) {
          this.#live.delete(conversation);
        }
        notify(live);
      });
    live.done = run;
    this.#running.add(run);
    return true;
  }

  /** Stops the answer and keeps what is written, saved once this resolves. */
  async stop(conversation: number): Promise<void> {
    const live = this.#live.get(conversation);
    if (live?.phase !== "answer") return;
    live.controller.abort();
    await live.done;
  }

  /** Stops the answer and keeps nothing: the conversation is being deleted. */
  drop(conversation: number): void {
    this.#failures.delete(conversation);
    const live = this.#live.get(conversation);
    if (live === undefined) return;
    live.dropped = true;
    live.controller.abort();
    this.#live.delete(conversation);
  }

  /** For when the conversations are erased or replaced by those of a backup. */
  dropAll(): void {
    for (const conversation of [...this.#live.keys()]) this.drop(conversation);
    this.#failures.clear();
  }

  /** Calls back at each change, until the returned function is called. */
  watch(conversation: number, onChange: () => void): () => void {
    const watchers = this.#live.get(conversation)?.watchers;
    watchers?.add(onChange);
    return () => watchers?.delete(onChange);
  }

  /** Stops everything, and waits until what is written is saved. */
  async close(): Promise<void> {
    for (const live of this.#live.values()) live.controller.abort();
    await Promise.all(this.#running);
  }

  async #run(conversation: number, live: Live): Promise<void> {
    const saved = await this.#answer(conversation, live);
    if (!saved || live.dropped || live.controller.signal.aborted) return;
    if (loadConversation(this.#deps.db, conversation)?.title !== null) return;
    live.phase = "title";
    notify(live);
    const title = await this.#title(conversation, live);
    if (title !== undefined) {
      setConversationTitle(this.#deps.db, conversation, title);
    }
  }

  /** True once the answer is in the conversation. */
  async #answer(conversation: number, live: Live): Promise<boolean> {
    const { db, connect, today, onFault } = this.#deps;
    const save = (parts: readonly MessagePart[], stopped: boolean) =>
      !live.dropped &&
      addMessage(db, conversation, { role: "assistant", parts, stopped });
    try {
      const { provider, model } = connect();
      const step = await provider
        .startAnswer({
          model,
          instructions: answerInstructions(today()),
          turns: toTurns(loadMessages(db, conversation)),
          tools: [],
        })
        .step(
          [],
          (text) => {
            live.text += text;
            notify(live);
          },
          AbortSignal.any([
            live.controller.signal,
            AbortSignal.timeout(ANSWER_TIMEOUT_MS),
          ]),
        );
      return save(partsOf(step), false);
    } catch (error) {
      const problem = error instanceof AssistantError ? error : undefined;
      if (problem === undefined) onFault(error);
      if (problem?.kind === "stopped" && live.text.trim() !== "") {
        return save([{ type: "text", text: live.text }], true);
      }
      if (!live.dropped) {
        this.#failures.set(conversation, { problem, text: live.text });
      }
      return false;
    }
  }

  /** Undefined when it fails: the start of the question stands in for it. */
  async #title(conversation: number, live: Live): Promise<string | undefined> {
    try {
      const { provider, model } = this.#deps.connect();
      const messages = loadMessages(this.#deps.db, conversation);
      const { text } = await provider
        .startAnswer(titleQuestion(model, messages))
        .step(
          [],
          () => undefined,
          AbortSignal.any([
            live.controller.signal,
            AbortSignal.timeout(TITLE_TIMEOUT_MS),
          ]),
        );
      return cleanTitle(text);
    } catch (error) {
      if (!(error instanceof AssistantError)) this.#deps.onFault(error);
      return undefined;
    }
  }
}

function notify(live: Live): void {
  for (const watcher of [...live.watchers]) watcher();
}

function partsOf({ text, cut }: Step): MessagePart[] {
  const parts: MessagePart[] = [];
  if (text.trim() !== "") parts.push({ type: "text", text });
  if (cut !== undefined) parts.push({ type: "cut", why: cut });
  if (parts.length === 0) throw new AssistantError("unreadable");
  return parts;
}
