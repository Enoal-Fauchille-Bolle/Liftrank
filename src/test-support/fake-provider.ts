// A stand-in for an AI provider: it gives the answers it was told to, in order, and
// keeps the requests it received.
import { once } from "node:events";
import { createServer, type IncomingHttpHeaders } from "node:http";
import type { AddressInfo } from "node:net";

export interface FakeReply {
  readonly status?: number;
  /** Sent as JSON, or as it is when it is text. */
  readonly body?: unknown;
  /** Server-sent events, sent instead of a body. */
  readonly events?: readonly object[];
  /** How the events end: a clean end, a lost connection, or silence. */
  readonly then?: "end" | "cut" | "wait";
}

export interface FakeRequest {
  readonly path: string;
  readonly headers: IncomingHttpHeaders;
  readonly body: Record<string, unknown>;
}

export interface FakeProvider {
  readonly address: string;
  readonly requests: FakeRequest[];
  /** Replies given one after the other. The last one is given again. */
  reply(...replies: FakeReply[]): void;
  close(): Promise<void>;
}

export async function startFakeProvider(): Promise<FakeProvider> {
  let replies: FakeReply[] = [];
  const requests: FakeRequest[] = [];

  const server = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.on("end", () => {
      const text = Buffer.concat(chunks).toString("utf8");
      requests.push({
        path: request.url ?? "",
        headers: request.headers,
        body: (text === "" ? {} : JSON.parse(text)) as Record<string, unknown>,
      });
      const reply = (replies.length > 1 ? replies.shift() : replies[0]) ?? {
        status: 500,
      };
      // Keeps the libraries from waiting between their tries.
      response.setHeader("retry-after-ms", "1");
      if (reply.events === undefined) {
        const isText = typeof reply.body === "string";
        response.writeHead(reply.status ?? 200, {
          "content-type": isText ? "text/html" : "application/json",
        });
        response.end(isText ? reply.body : JSON.stringify(reply.body ?? {}));
        return;
      }
      response.writeHead(reply.status ?? 200, {
        "content-type": "text/event-stream",
      });
      for (const event of reply.events) {
        const name =
          "type" in event && typeof event.type === "string"
            ? `event: ${event.type}\n`
            : "";
        response.write(`${name}data: ${JSON.stringify(event)}\n\n`);
      }
      if (reply.then === "cut") {
        // Later, so that the events leave first.
        setTimeout(() => response.destroy(), 20);
      } else if (reply.then !== "wait") {
        response.end();
      }
    });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address() as AddressInfo;

  return {
    address: `http://127.0.0.1:${String(port)}`,
    requests,
    reply: (...next) => {
      replies = next;
      requests.length = 0;
    },
    close: async () => {
      server.closeAllConnections();
      server.close();
      await once(server, "close");
    },
  };
}

// The events of each API, reduced to the fields the app reads.

type Block =
  | { type: "text"; text: string }
  | { type: "thinking"; thinking: string; signature: string }
  | { type: "tool_use"; id: string; name: string; input: object };

export function anthropicEvents(
  blocks: readonly Block[],
  stopReason: string,
): object[] {
  return [
    {
      type: "message_start",
      message: {
        id: "msg_1",
        type: "message",
        role: "assistant",
        model: "claude",
        content: [],
        stop_reason: null,
        stop_sequence: null,
        usage: {
          input_tokens: 10,
          cache_read_input_tokens: 5,
          output_tokens: 1,
        },
      },
    },
    ...blocks.flatMap((block, index) => [
      { type: "content_block_start", index, content_block: emptied(block) },
      ...deltas(block).map((delta) => ({
        type: "content_block_delta",
        index,
        delta,
      })),
      { type: "content_block_stop", index },
    ]),
    {
      type: "message_delta",
      delta: { stop_reason: stopReason, stop_sequence: null },
      usage: { output_tokens: 7 },
    },
    { type: "message_stop" },
  ];
}

function emptied(block: Block): object {
  switch (block.type) {
    case "text":
      return { ...block, text: "" };
    case "thinking":
      return { ...block, thinking: "", signature: "" };
    case "tool_use":
      return { ...block, input: {} };
  }
}

function deltas(block: Block): object[] {
  switch (block.type) {
    case "text":
      return halves(block.text).map((text) => ({ type: "text_delta", text }));
    case "thinking":
      return [
        { type: "thinking_delta", thinking: block.thinking },
        { type: "signature_delta", signature: block.signature },
      ];
    case "tool_use":
      return halves(JSON.stringify(block.input)).map((partial_json) => ({
        type: "input_json_delta",
        partial_json,
      }));
  }
}

export function responsesEvents(
  text: string,
  output: readonly object[],
  end: object = { status: "completed" },
): object[] {
  const status = (end as { status: string }).status;
  return [
    ...halves(text).map((delta) => ({
      type: "response.output_text.delta",
      delta,
    })),
    {
      type: `response.${status}`,
      response: {
        id: "resp_1",
        output,
        usage: { input_tokens: 15, output_tokens: 7 },
        ...end,
      },
    },
  ];
}

export function chatEvents(
  deltas: readonly object[],
  finishReason: string,
  /** What a provider writes beside the tokens, such as the price. */
  more: object = {},
): object[] {
  return [
    ...deltas.map((delta) => ({
      choices: [{ index: 0, delta, finish_reason: null }],
    })),
    { choices: [{ index: 0, delta: {}, finish_reason: finishReason }] },
    {
      choices: [],
      usage: { prompt_tokens: 15, completion_tokens: 7, ...more },
    },
  ];
}

function halves(text: string): string[] {
  const middle = Math.ceil(text.length / 2);
  return [text.slice(0, middle), text.slice(middle)].filter(
    (half) => half !== "",
  );
}
