import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  chatEvents,
  startFakeProvider,
  type FakeProvider,
} from "../test-support/fake-provider.ts";
import { CompatibleProvider } from "./compatible.ts";
import { tryModel } from "./try-model.ts";

let fake: FakeProvider;
beforeAll(async () => {
  fake = await startFakeProvider();
});
afterAll(() => fake.close());

const run = () =>
  tryModel(
    new CompatibleProvider(fake.address),
    "some-model",
    new AbortController().signal,
  );
const ok = { events: chatEvents([{ content: "OK" }], "stop") };
const refusal = {
  status: 400,
  body: { error: { message: "this model takes no tool" } },
};

describe("tryModel", () => {
  it("works when the model calls the tool", async () => {
    const call = { index: 0, id: "c1", function: { name: "check" } };
    fake.reply({ events: chatEvents([{ tool_calls: [call] }], "tool_calls") });
    expect(await run()).toBe("works");
  });

  it("tells a model that answers without the tool", async () => {
    fake.reply(ok);
    expect(await run()).toBe("no_tools");
  });

  it("asks again without the tool when the provider refuses it", async () => {
    fake.reply(refusal, ok);
    expect(await run()).toBe("no_tools");
    expect(fake.requests[1]?.body).not.toHaveProperty("tools");
  });

  it("reports the first refusal when the tool was not the reason", async () => {
    fake.reply(refusal, { status: 401 });
    await expect(run()).rejects.toMatchObject({
      kind: "rejected",
      detail: "this model takes no tool",
    });
  });
});
