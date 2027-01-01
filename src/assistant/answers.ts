// The answers being written. Each goes on without the page that asked for it, so it can be
// left, reopened or read on another device meanwhile.
import {
  addMessage,
  loadCard,
  loadConversation,
  loadMessages,
  setConversationTitle,
  type ChartAsk,
  type MessagePart,
  type NewMessage,
  type Proposal,
  type ProposalPart,
  type ReadItem,
} from "../db/conversations.ts";
import { addPaidRequest, type PaidRequest } from "../db/assistant-usage.ts";
import type { Db } from "../db/client.ts";
import { AssistantError } from "./errors.ts";
import {
  answerInstructions,
  cleanTitle,
  titleQuestion,
  toTurns,
} from "./instructions.ts";
import type {
  Provider,
  Question,
  Step,
  Tool,
  ToolCall,
  ToolResult,
  Usage,
} from "./provider.ts";

/** A model installed at home may be slow, but an answer does not last forever. */
const ANSWER_TIMEOUT_MS = 10 * 60_000;
const TITLE_TIMEOUT_MS = 60_000;
/** Reads one question may take: each costs the user money and time. */
export const MAX_READS = 12;

/** The answer first, then the title of a conversation that has none. */
export type Phase = "answer" | "title";

/** What the answer is made of while it is written, in the order it is shown. */
export type Written =
  Extract<MessagePart, { type: "text" | "chart" }> | ProposalPart;

/** Why the last question has no answer, kept until it is asked again. */
export interface Failure {
  /** Undefined for a fault of the app itself. */
  readonly problem: AssistantError | undefined;
  /** What was written before, without its proposals, which were never saved. */
  readonly written: readonly Written[];
  readonly reads: readonly ReadItem[];
}

/** What the AI may read of the user's data, show of it or propose. It changes nothing. */
export interface Reads {
  readonly tools: readonly Tool[];
  /** Never throws for what the AI wrote: `failed` tells it what to correct. */
  run(call: ToolCall): {
    readonly text: string;
    readonly failed?: boolean;
    /** Absent when nothing was read. */
    readonly item?: ReadItem;
    /** Shown in the answer, after what is written so far. */
    readonly chart?: ChartAsk;
    /** A change for the user to approve, shown at the same place. */
    readonly proposal?: Proposal;
  };
}

interface Live {
  phase: Phase;
  written: readonly Written[];
  /** What was read so far, each thing once. */
  reads: readonly ReadItem[];
  /** True once the conversation is gone: nothing more is saved in it. */
  dropped: boolean;
  readonly controller: AbortController;
  readonly watchers: Set<() => void>;
  done: Promise<void>;
}

export interface AnswersDeps {
  readonly db: Db;
  /** Throws an `AssistantError` when the access to the AI is not complete. */
  readonly connect: (conversation: number) => {
    readonly provider: Provider;
    readonly model: string;
  };
  readonly reads: Reads;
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
  live(
    conversation: number,
  ): Pick<Live, "phase" | "written" | "reads"> | undefined {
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
      written: [],
      reads: [],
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
    const { db, connect, reads, today, onFault } = this.#deps;
    const save = (parts: NewMessage["parts"], stopped: boolean) =>
      !live.dropped &&
      addMessage(db, conversation, { role: "assistant", parts, stopped });
    try {
      const { provider, model } = connect(conversation);
      const spent = this.#spending(conversation, live, model, "answer");
      const cut = await this.#write(live, provider, spent, {
        model,
        instructions: answerInstructions(today()),
        turns: toTurns(loadMessages(db, conversation), (id) =>
          loadCard(db, id),
        ),
        tools: reads.tools,
      });
      return save(partsOf(live, cut), false);
    } catch (error) {
      const problem = error instanceof AssistantError ? error : undefined;
      if (problem === undefined) onFault(error);
      if (problem?.kind === "stopped" && live.written.length > 0) {
        return save(partsOf(live), true);
      }
      if (!live.dropped) {
        const { reads } = live;
        const written = live.written.filter(({ type }) => type !== "proposal");
        this.#failures.set(conversation, { problem, written, reads });
      }
      return false;
    }
  }

  /** Writes the answer in `live`, reading what the AI asks for between two steps. */
  async #write(
    live: Live,
    provider: Provider,
    spent: (usage: Usage | undefined) => void,
    question: Question,
  ): Promise<Step["cut"]> {
    const answer = provider.startAnswer(question);
    const signal = AbortSignal.any([
      live.controller.signal,
      AbortSignal.timeout(ANSWER_TIMEOUT_MS),
    ]);
    let results: ToolResult[] = [];
    let left = MAX_READS;
    for (;;) {
      const before = live.written;
      let added = "";
      const last = left <= 0;
      const { calls, cut, usage } = await answer.step(
        results,
        (text) => {
          added += text;
          live.written = withText(before, added);
          notify(live);
        },
        signal,
        last,
      );
      spent(usage);
      if (calls.length === 0 || last) return cut;
      results = calls.map((call) => {
        if (left <= 0) {
          return {
            id: call.id,
            text: "Not read: this question has used all its reads. Answer with what you have, and say what is missing.",
            failed: true,
          };
        }
        left -= 1;
        const done = this.#deps.reads.run(call);
        const { text, failed = false, item, chart, proposal } = done;
        if (item !== undefined) live.reads = withItem(live.reads, item);
        if (chart !== undefined) {
          live.written = [...live.written, { type: "chart", ask: chart }];
        }
        if (proposal !== undefined) {
          live.written = [...live.written, { type: "proposal", ...proposal }];
        }
        return { id: call.id, text, failed };
      });
      notify(live);
      // Reading holds the server, so a stop asked meanwhile is heard here.
      await new Promise((resolve) => setImmediate(resolve));
    }
  }

  /** Keeps what each request took, billed even when its answer is not kept. */
  #spending(
    conversation: number,
    live: Live,
    model: string,
    purpose: PaidRequest["purpose"],
  ) {
    return (usage: Usage | undefined) => {
      if (usage === undefined || live.dropped) return;
      const { input, output, cost = null } = usage;
      addPaidRequest(this.#deps.db, conversation, {
        model,
        purpose,
        input,
        output,
        cost,
      });
    };
  }

  /** Undefined when it fails: the start of the question stands in for it. */
  async #title(conversation: number, live: Live): Promise<string | undefined> {
    try {
      const { provider, model } = this.#deps.connect(conversation);
      const messages = loadMessages(this.#deps.db, conversation);
      const { text, usage } = await provider
        .startAnswer(titleQuestion(model, messages))
        .step(
          [],
          () => undefined,
          AbortSignal.any([
            live.controller.signal,
            AbortSignal.timeout(TITLE_TIMEOUT_MS),
          ]),
        );
      this.#spending(conversation, live, model, "title")(usage);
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

/** What is written in a new step is a paragraph of its own. */
function withText(before: readonly Written[], added: string) {
  if (added.trim() === "") return before;
  const last = before.at(-1);
  if (last?.type !== "text") {
    return [...before, { type: "text", text: added } as const];
  }
  const text = `${last.text.trimEnd()}\n\n${added.trimStart()}`;
  return [...before.slice(0, -1), { type: "text", text } as const];
}

function partsOf(
  { written, reads }: Live,
  cut?: Step["cut"],
): NewMessage["parts"] {
  const parts: (MessagePart | ProposalPart)[] = [...written];
  if (cut !== undefined) parts.push({ type: "cut", why: cut });
  if (parts.length === 0) throw new AssistantError("unreadable");
  if (reads.length > 0) parts.push({ type: "read", items: [...reads] });
  return parts;
}

function withItem(
  items: readonly ReadItem[],
  item: ReadItem,
): readonly ReadItem[] {
  const same = (other: ReadItem) =>
    (["what", "name", "from", "to"] as const).every(
      (key) => other[key] === item[key],
    );
  return items.some(same) ? items : [...items, item];
}
