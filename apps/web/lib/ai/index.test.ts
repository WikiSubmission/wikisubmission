import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { MAX_BODY_BYTES } from "@ws/db/contract";
import {
  AiRequestError,
  aiLimitMessage,
  CHAT_TURN_CHARS,
  CHAT_TURNS,
  chatTurns,
  imageErrorMessage,
} from "./index.ts";

describe("chatTurns", () => {
  test("a long conversation sends its last turns, each cut, well under the body cap", () => {
    const turns = Array.from({ length: 40 }, (_, i) => ({
      role: i % 2 ? ("assistant" as const) : ("user" as const),
      text: `${i} ${"ﷲ".repeat(5000)}`,
    }));
    const sent = chatTurns(turns);
    assert.equal(sent.length, CHAT_TURNS);
    assert.equal(sent[0]?.text.startsWith("32 "), true);
    assert.ok(sent.every((t) => t.text.length <= CHAT_TURN_CHARS));
    const body = JSON.stringify({ message: "x".repeat(1000), turns: sent, deep: false });
    assert.ok(new TextEncoder().encode(body).length < MAX_BODY_BYTES);
  });

  test("a short conversation goes whole", () => {
    const turns = [
      { role: "user" as const, text: "Who was Joseph?" },
      { role: "assistant" as const, text: "A prophet." },
    ];
    assert.deepEqual(chatTurns(turns), turns);
  });
});

describe("chat limit messages", () => {
  test("a guest is told to sign in for more or wait for the reset, and a deeper limit offers Fast", () => {
    const guest = aiLimitMessage(new AiRequestError("guest_daily", 30, "2026-10-09T00:00:00Z"));
    assert.match(guest, /resets/);
    assert.match(guest, /Sign in for more/);
    assert.match(aiLimitMessage(new AiRequestError("deep_daily")), /Turn Fast on/);
  });
  test("burst and concurrency limits explain the next step", () => {
    assert.match(aiLimitMessage(new AiRequestError("burst", 12)), /12 seconds/);
    assert.match(aiLimitMessage(new AiRequestError("busy")), /already being written/);
  });
  test("a declined question says so, apart from a failure that may clear", () => {
    assert.match(
      aiLimitMessage(new AiRequestError(undefined, undefined, undefined, "declined")),
      /does not answer that/,
    );
    assert.match(
      aiLimitMessage(new AiRequestError(undefined, undefined, undefined, "upstream")),
      /could not answer just now/,
    );
  });
  test("an account quota includes its reset time", () => {
    assert.match(
      aiLimitMessage(new AiRequestError("member_daily", 30, "2026-10-09T00:00:00Z")),
      /resets/,
    );
  });
});

describe("image refusals", () => {
  test("a service missing an engine's keys names that engine, not the image model at large", () => {
    assert.equal(imageErrorMessage("config", "canva"), "Canva is not set up on the AI service.");
    assert.equal(imageErrorMessage("config"), "OpenAI is not set up on the AI service.");
  });
  test("a refused input says why, and any other failure asks for another try", () => {
    assert.equal(imageErrorMessage("input", "openai", "topic is too long"), "Topic is too long.");
    assert.match(imageErrorMessage("upstream", "canva"), /did not come back/);
  });
});
