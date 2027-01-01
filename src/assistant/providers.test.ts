import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  anthropicEvents,
  chatEvents,
  responsesEvents,
  startFakeProvider,
  type FakeProvider,
  type FakeReply,
} from "../test-support/fake-provider.ts";
import { AnthropicProvider } from "./anthropic.ts";
import { CompatibleProvider } from "./compatible.ts";
import { connect } from "./connect.ts";
import type { AssistantError } from "./errors.ts";
import { OpenAIProvider } from "./openai.ts";
import type { Provider, Question, Step } from "./provider.ts";

let fake: FakeProvider;
beforeAll(async () => {
  fake = await startFakeProvider();
});
afterAll(() => fake.close());

const question: Question = {
  model: "some-model",
  instructions: "Answer about training.",
  turns: [
    { role: "user", text: "Hello" },
    { role: "assistant", text: "Hi" },
    { role: "user", text: "My bench rank?" },
  ],
  tools: [
    {
      name: "read_rank",
      description: "Reads a rank.",
      input: { type: "object", properties: { exercise: { type: "string" } } },
    },
  ],
};
const call = { id: "c1", name: "read_rank", input: { exercise: "bench" } };
const result = { id: "c1", text: "Gold 2" };
const signal = () => new AbortController().signal;

const reasoning = {
  type: "reasoning",
  id: "rs_1",
  summary: [],
  encrypted_content: "sealed",
};
const functionCall = {
  type: "function_call",
  id: "fc_1",
  call_id: "c1",
  name: "read_rank",
  arguments: '{"exercise":"bench"}',
  status: "completed",
};
const responseMessage = (text: string) => ({
  type: "message",
  id: "m_1",
  role: "assistant",
  status: "completed",
  content: [{ type: "output_text", text, annotations: [] }],
});

/** The same two steps as each provider writes them: a call, then the answer. */
const providers: {
  name: string;
  make: () => Provider;
  asks: object[];
  answers: object[];
  tooLong: object[];
  refuses: object[];
}[] = [
  {
    name: "anthropic",
    make: () => new AnthropicProvider("the-key", fake.address),
    asks: anthropicEvents(
      [
        { type: "thinking", thinking: "Look it up.", signature: "signed" },
        { type: "text", text: "Let me look." },
        { type: "tool_use", ...call },
      ],
      "tool_use",
    ),
    answers: anthropicEvents([{ type: "text", text: "Gold 2." }], "end_turn"),
    tooLong: anthropicEvents(
      [
        { type: "text", text: "Gold" },
        { type: "tool_use", ...call },
      ],
      "max_tokens",
    ),
    refuses: anthropicEvents([{ type: "text", text: "No." }], "refusal"),
  },
  {
    name: "openai",
    make: () => new OpenAIProvider("the-key", fake.address),
    asks: responsesEvents("Let me look.", [
      reasoning,
      responseMessage("Let me look."),
      functionCall,
    ]),
    answers: responsesEvents("Gold 2.", [responseMessage("Gold 2.")]),
    tooLong: responsesEvents("Gold", [functionCall], {
      status: "incomplete",
      incomplete_details: { reason: "max_output_tokens" },
    }),
    refuses: responsesEvents("No.", [], {
      status: "incomplete",
      incomplete_details: { reason: "content_filter" },
    }),
  },
  {
    name: "compatible",
    make: () => new CompatibleProvider(fake.address, "the-key"),
    asks: chatEvents(
      [
        { role: "assistant", content: "Let me ", reasoning_content: "Look " },
        { content: "look.", reasoning_content: "it up." },
        {
          tool_calls: [
            {
              index: 0,
              id: "c1",
              type: "function",
              function: { name: "read_rank", arguments: '{"exercise"' },
              extra_content: { signature: "signed" },
            },
          ],
        },
        { tool_calls: [{ index: 0, function: { arguments: ':"bench"}' } }] },
      ],
      "tool_calls",
    ),
    answers: chatEvents([{ content: "Gold " }, { content: "2." }], "stop"),
    tooLong: chatEvents(
      [
        { content: "Gold" },
        {
          tool_calls: [{ index: 0, id: "c1", function: { name: "read_rank" } }],
        },
      ],
      "length",
    ),
    refuses: chatEvents([{ content: "No." }], "content_filter"),
  },
];

describe.each(providers)("$name", ({ make, ...events }) => {
  const step = (given: Provider = make()): Promise<Step> =>
    given.startAnswer(question).step([], () => undefined, signal());
  const failure = async (...replies: FakeReply[]) => {
    fake.reply(...replies);
    return step().then(
      () => {
        throw new Error("expected a failure");
      },
      (error: unknown) => error as AssistantError,
    );
  };

  it("calls a tool, then answers with its result", async () => {
    fake.reply({ events: events.asks }, { events: events.answers });
    const answer = make().startAnswer(question);
    const heard: string[] = [];
    const listen = (text: string) => heard.push(text);

    expect(await answer.step([], listen, signal())).toEqual({
      text: "Let me look.",
      calls: [call],
      usage: { input: 15, output: 7 },
    });
    expect(heard).toHaveLength(2);
    expect(heard.join("")).toBe("Let me look.");

    expect(await answer.step([result], listen, signal())).toEqual({
      text: "Gold 2.",
      calls: [],
      usage: { input: 15, output: 7 },
    });
    expect(fake.requests).toHaveLength(2);
    expect(fake.requests[1]?.body).not.toHaveProperty("tool_choice");
  });

  it("asks for a last answer without a call, its tools still listed", async () => {
    fake.reply({ events: events.asks }, { events: events.answers });
    const answer = make().startAnswer(question);
    await answer.step([], () => undefined, signal());
    await answer.step([result], () => undefined, signal(), true);
    const { tool_choice: choice, tools } = fake.requests[1]?.body ?? {};
    expect([choice, (choice as { type?: string }).type]).toContain("none");
    expect(tools).toHaveLength(1);
  });

  it("says when the text ends early, and drops the unfinished call", async () => {
    fake.reply({ events: events.tooLong });
    expect(await step()).toMatchObject({
      text: "Gold",
      calls: [],
      cut: "length",
    });
    fake.reply({ events: events.refuses });
    expect(await step()).toMatchObject({ text: "No.", cut: "refusal" });
  });

  it("reduces each refusal to what the user can do", async () => {
    const refusal = (status: number, error: object): FakeReply => ({
      status,
      body: { type: "error", error },
    });
    const cases: [FakeReply, string][] = [
      [refusal(401, { type: "authentication_error" }), "key_refused"],
      [refusal(403, { type: "permission_error" }), "key_refused"],
      [refusal(402, { type: "billing_error" }), "no_credit"],
      [
        refusal(429, { type: "insufficient_quota", code: "anything" }),
        "no_credit",
      ],
      [refusal(429, { type: "rate_limit_error" }), "too_many_requests"],
      [refusal(404, { type: "not_found_error" }), "unknown_model"],
      [refusal(503, { type: "overloaded_error" }), "provider_down"],
    ];
    for (const [reply, kind] of cases) {
      expect((await failure(reply)).kind).toBe(kind);
    }
  });

  it("gives the provider's own words for any other refusal", async () => {
    const error = await failure({
      status: 400,
      body: { error: { type: "invalid_request_error", message: "Too big" } },
    });
    expect(error.kind).toBe("rejected");
    expect(error.detail).toContain("Too big");
  });

  it("tries again by itself when the provider is busy", async () => {
    fake.reply({ status: 503 }, { events: events.answers });
    expect((await step()).text).toBe("Gold 2.");
    expect(fake.requests).toHaveLength(2);
  });

  it("reports an answer that is cut or is not one", async () => {
    const begun = events.answers.slice(0, 2);
    expect((await failure({ events: begun, then: "cut" })).kind).toBe(
      "unreachable",
    );
    expect((await failure({ events: [] })).kind).toBe("unreadable");
    expect((await failure({ body: "<p>A web page</p>" })).kind).toBe(
      "unreadable",
    );
  });

  it("stops when asked, and gives up when it takes too long", async () => {
    const begun = events.answers.slice(0, -2);
    fake.reply({ events: begun, then: "wait" });
    const stop = new AbortController();
    await expect(
      make()
        .startAnswer(question)
        .step(
          [],
          () => {
            stop.abort();
          },
          stop.signal,
        ),
    ).rejects.toMatchObject({ kind: "stopped" });

    await expect(
      make()
        .startAnswer(question)
        .step([], () => undefined, AbortSignal.timeout(50)),
    ).rejects.toMatchObject({ kind: "too_slow" });
  });

  it("reports a list of models it cannot get", async () => {
    fake.reply({ status: 401, body: { error: {} } });
    await expect(make().listModels(signal())).rejects.toMatchObject({
      kind: "key_refused",
    });
    fake.reply({ body: "<p>A web page</p>" });
    await expect(make().listModels(signal())).rejects.toMatchObject({
      kind: "unreadable",
    });
  });
});

describe("what is sent", () => {
  async function exchange(given: (typeof providers)[number] | undefined) {
    if (given === undefined) throw new Error("no such provider");
    fake.reply({ events: given.asks }, { events: given.answers });
    const answer = given.make().startAnswer(question);
    await answer.step([], () => undefined, signal());
    await answer.step([result], () => undefined, signal());
    const [first, second] = fake.requests;
    if (first === undefined || second === undefined) throw new Error("missing");
    return { first, second };
  }

  it("gives anthropic its reasoning back untouched", async () => {
    const { first, second } = await exchange(providers[0]);
    expect(first.path).toBe("/v1/messages");
    expect(first.headers.authorization).toBe("Bearer the-key");
    expect(first.body).toMatchObject({
      model: "some-model",
      system: "Answer about training.",
      messages: question.turns.map(({ role, text }) => ({
        role,
        content: text,
      })),
      tools: [{ name: "read_rank" }],
    });
    expect((second.body.messages as unknown[]).slice(3)).toMatchObject([
      {
        role: "assistant",
        content: [
          { type: "thinking", thinking: "Look it up.", signature: "signed" },
          { type: "text", text: "Let me look." },
          { type: "tool_use", ...call },
        ],
      },
      {
        role: "user",
        content: [
          { type: "tool_result", tool_use_id: "c1", content: "Gold 2" },
        ],
      },
    ]);
  });

  it("asks openai to keep nothing, and gives its reasoning back", async () => {
    const { first, second } = await exchange(providers[1]);
    expect(first.path).toBe("/responses");
    expect(first.headers.authorization).toBe("Bearer the-key");
    expect(first.body).toMatchObject({
      store: false,
      instructions: "Answer about training.",
    });
    expect((second.body.input as unknown[]).slice(3)).toMatchObject([
      reasoning,
      { type: "message" },
      { type: "function_call", call_id: "c1" },
      { type: "function_call_output", call_id: "c1", output: "Gold 2" },
    ]);
  });

  it("gives a compatible provider the fields it added", async () => {
    const { first, second } = await exchange(providers[2]);
    expect(first.path).toBe("/chat/completions");
    expect(first.headers.authorization).toBe("Bearer the-key");
    expect((second.body.messages as unknown[]).slice(4)).toEqual([
      {
        role: "assistant",
        content: "Let me look.",
        reasoning_content: "Look it up.",
        tool_calls: [
          {
            id: "c1",
            type: "function",
            function: {
              name: "read_rank",
              arguments: '{"exercise":"bench"}',
            },
            extra_content: { signature: "signed" },
          },
        ],
      },
      { role: "tool", tool_call_id: "c1", content: "Gold 2" },
    ]);
  });

  it("takes nothing from the server's environment", async () => {
    for (const name of [
      "OPENAI_API_KEY",
      "OPENAI_ADMIN_KEY",
      "OPENAI_ORG_ID",
      "OPENAI_PROJECT_ID",
      "ANTHROPIC_API_KEY",
      "ANTHROPIC_AUTH_TOKEN",
    ]) {
      vi.stubEnv(name, "from-the-server");
    }
    try {
      for (const { make, answers } of providers) {
        fake.reply({ events: answers });
        await make()
          .startAnswer(question)
          .step([], () => undefined, signal());
        expect(JSON.stringify(fake.requests)).not.toContain("from-the-server");
      }
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe("the list of models", () => {
  it("leaves out the retired ones of anthropic", async () => {
    const model = (id: string, lifecycle: string) => ({
      id,
      display_name: `Name of ${id}`,
      lifecycle,
    });
    fake.reply({
      body: { data: [model("new", "active"), model("old", "retired")] },
    });
    expect(
      await new AnthropicProvider("k", fake.address).listModels(signal()),
    ).toEqual([{ id: "new", name: "Name of new" }]);
  });

  it("keeps the models of openai that converse, newest first", async () => {
    fake.reply({
      body: {
        data: [
          { id: "gpt-5", created: 1 },
          { id: "gpt-6-realtime", created: 4 },
          { id: "text-embedding-3", created: 3 },
          { id: "gpt-6", created: 2 },
        ],
      },
    });
    expect(
      await new OpenAIProvider("k", fake.address).listModels(signal()),
    ).toEqual([{ id: "gpt-6" }, { id: "gpt-5" }]);
  });

  it("leaves out the compatible ones known not to take tools", async () => {
    fake.reply({
      body: {
        data: [
          { id: "unsaid" },
          { id: "with", supported_parameters: ["tools"] },
          { id: "without", supported_parameters: ["top_p"] },
        ],
      },
    });
    expect(
      await new CompatibleProvider(fake.address).listModels(signal()),
    ).toEqual([{ id: "unsaid" }, { id: "with" }]);
  });

  it("is empty when nothing is installed yet", async () => {
    fake.reply({ body: { object: "list", data: null } });
    expect(
      await new CompatibleProvider(fake.address).listModels(signal()),
    ).toEqual([]);
  });

  it("does not take a missing list for a missing model", async () => {
    fake.reply({ status: 404, body: { error: { message: "no such page" } } });
    await expect(
      new CompatibleProvider(fake.address).listModels(signal()),
    ).rejects.toMatchObject({ kind: "unreadable" });
  });
});

describe("a compatible provider", () => {
  it("is sent no key when it needs none", async () => {
    fake.reply({ body: { data: [] } });
    await new CompatibleProvider(fake.address).listModels(signal());
    expect(fake.requests[0]?.headers).not.toHaveProperty("authorization");
  });

  it("may send whole calls without numbering them", async () => {
    const whole = (id: string) => ({
      id,
      function: { name: "read_rank", arguments: "" },
    });
    fake.reply({
      events: chatEvents([{ tool_calls: [whole("a"), whole("b")] }], "stop"),
    });
    const { calls } = await new CompatibleProvider(fake.address)
      .startAnswer(question)
      .step([], () => undefined, signal());
    expect(calls).toEqual([
      { id: "a", name: "read_rank", input: {} },
      { id: "b", name: "read_rank", input: {} },
    ]);
  });

  it("is reported when nothing answers at its address", async () => {
    const closed = await startFakeProvider();
    await closed.close();
    await expect(
      new CompatibleProvider(closed.address).listModels(signal()),
    ).rejects.toMatchObject({ kind: "unreachable" });
  });
});

describe("connect", () => {
  it("needs a key, except for a compatible provider", () => {
    expect(connect({ provider: "anthropic", apiKey: "k" })).toBeInstanceOf(
      AnthropicProvider,
    );
    expect(connect({ provider: "openai", apiKey: "k" })).toBeInstanceOf(
      OpenAIProvider,
    );
    expect(
      connect({ provider: "compatible", address: fake.address }),
    ).toBeInstanceOf(CompatibleProvider);
    expect(() => connect({ provider: "openai" })).toThrow("key_refused");
  });
});

describe("the tokens of a compatible provider", () => {
  const ask = () =>
    new CompatibleProvider(fake.address, "the-key")
      .startAnswer(question)
      .step([], () => undefined, signal());
  const says = (more: object = {}) => ({
    events: chatEvents([{ content: "Gold 2." }], "stop", more),
  });
  const usage = { input: 15, output: 7 };

  it.each([
    "",
    { detail: [{ loc: ["body", "stream_options"], msg: "Extra inputs" }] },
    { error: { message: "Unknown field: stream_options" } },
  ])("are asked for, and not again once refused: %j", async (body) => {
    fake.reply({ status: 422, body }, says());
    const answer = new CompatibleProvider(fake.address).startAnswer(question);
    await answer.step([], () => undefined, signal());
    await answer.step([], () => undefined, signal());
    expect(fake.requests.map(({ body }) => body["stream_options"])).toEqual([
      { include_usage: true },
      undefined,
      undefined,
    ]);
  });

  it("are not the reason of another refusal", async () => {
    fake.reply({ status: 400, body: { error: { message: "Too long" } } });
    await expect(ask()).rejects.toMatchObject({ detail: "Too long" });
    expect(fake.requests).toHaveLength(1);
  });

  it("come with the price when the provider gives it", async () => {
    fake.reply(says({ cost: 0.0012, is_byok: false }));
    expect((await ask()).usage).toEqual({ ...usage, cost: 0.0012 });
  });

  it("add what the user's own provider takes to the fee", async () => {
    const details = { upstream_inference_cost: 0.5 };
    fake.reply(says({ cost: 0.25, is_byok: true, cost_details: details }));
    expect((await ask()).usage).toEqual({ ...usage, cost: 0.75 });
    fake.reply(says({ cost: 0.25, is_byok: true }));
    expect((await ask()).usage).toEqual(usage);
  });

  it("have no price when it is not a number", async () => {
    fake.reply(says({ cost: { total: 1 } }));
    expect((await ask()).usage).toEqual(usage);
  });
});

describe("the context of a model", () => {
  it("is read where the provider gives it", async () => {
    const model = { id: "new", display_name: "New", lifecycle: "active" };
    fake.reply({ body: { data: [{ ...model, max_input_tokens: 200_000 }] } });
    expect(
      await new AnthropicProvider("k", fake.address).listModels(signal()),
    ).toEqual([{ id: "new", name: "New", context: 200_000 }]);

    const data = [{ id: "a", context_length: 8192 }, { id: "b" }];
    fake.reply({ body: { data } });
    expect(
      await new CompatibleProvider(fake.address).listModels(signal()),
    ).toEqual([{ id: "a", context: 8192 }, { id: "b" }]);
  });
});
