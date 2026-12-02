import assert from "node:assert/strict";
import { test } from "node:test";
import { dollars, foldClaude, foldOpenAi, modelName, monthStart, openAiProduct } from "./spend.ts";

const now = new Date("2026-10-08T03:00:00Z");

test("Anthropic's cost is summed by day and model, tokens by model, from the first of the month", () => {
  const spend = foldClaude(
    [
      {
        starting_at: "2026-09-30T00:00:00Z",
        results: [
          {
            amount: "50",
            currency: "USD",
            cost_type: "tokens",
            model: "claude-haiku-5-5",
            token_type: "output_tokens",
          },
        ],
      },
      {
        starting_at: "2026-10-01T00:00:00Z",
        results: [
          {
            amount: "10.5",
            currency: "USD",
            cost_type: "tokens",
            model: "claude-haiku-5-5",
            token_type: "uncached_input_tokens",
          },
          { amount: "2", currency: "USD", cost_type: "web_search", model: null, token_type: null },
          {
            amount: "nope",
            currency: "USD",
            cost_type: "tokens",
            model: "claude-opus-5-5",
            token_type: null,
          },
        ],
      },
      { starting_at: "2026-10-02T00:00:00Z", results: [] },
    ],
    [
      {
        starting_at: "2026-10-01T00:00:00Z",
        results: [
          {
            model: "claude-haiku-5-5",
            uncached_input_tokens: 600,
            cache_read_input_tokens: 300,
            cache_creation: { ephemeral_5m_input_tokens: 100, ephemeral_1h_input_tokens: 0 },
            output_tokens: 40,
          },
          {
            model: null,
            uncached_input_tokens: 9,
            cache_read_input_tokens: 9,
            cache_creation: { ephemeral_5m_input_tokens: 9, ephemeral_1h_input_tokens: 9 },
            output_tokens: 9,
          },
        ],
      },
    ],
    now,
  );
  assert.deepEqual(
    spend.days.map((d) => [d.date, d.cents, d.input, d.cached, d.output, d.requests]),
    [
      ["2026-09-30", 50, 0, 0, 0, null],
      ["2026-10-01", 12.5, 700, 300, 40, null],
      ["2026-10-02", 0, 0, 0, 0, null],
    ],
  );
  assert.equal(spend.monthCents, 12.5);
  assert.equal(spend.windowCents, 62.5);
  assert.deepEqual(spend.models, [
    { model: "claude-haiku-5-5", cents: 60.5, requests: null, input: 700, cached: 300, output: 40 },
  ]);
  assert.equal(spend.cacheShare, 0.3);
  assert.equal(spend.requests, null);
});

test("OpenAI's dollars become cents by day and product, and its usage counts requests", () => {
  const day = Date.UTC(2026, 9, 7) / 1000;
  const spend = foldOpenAi(
    [
      {
        start_time: day,
        results: [
          { amount: { value: 0.4, currency: "usd" }, line_item: "gpt-image-1 image, output" },
          { amount: { value: 0.01, currency: "usd" }, line_item: "gpt-image-1 text, input" },
          { amount: { value: 0.002, currency: "usd" }, line_item: "text-embedding-3-small" },
        ],
      },
    ],
    [
      {
        start_time: day,
        results: [
          {
            model: "gpt-image-1-2025-04-23",
            num_model_requests: 3,
            input_tokens: 500,
            input_cached_tokens: 100,
            output_tokens: 9000,
          },
        ],
      },
    ],
    [
      {
        start_time: day,
        results: [{ model: "text-embedding-3-small", num_model_requests: 16, input_tokens: 131 }],
      },
    ],
    now,
  );
  assert.deepEqual(spend.days, [
    { date: "2026-10-07", cents: 41.2, input: 531, cached: 100, output: 9000, requests: 19 },
  ]);
  assert.deepEqual(spend.models, [
    { model: "gpt-image-1", cents: 41, requests: 3, input: 400, cached: 100, output: 9000 },
    { model: "text-embedding-3-small", cents: 0.2, requests: 16, input: 131, cached: 0, output: 0 },
  ]);
  assert.equal(spend.requests, 19);
  assert.equal(spend.monthCents, 41.2);
});

test("nothing spent is nothing, not a division by zero", () => {
  assert.deepEqual(foldClaude([], [], now), {
    days: [],
    monthCents: 0,
    windowCents: 0,
    models: [],
    cacheShare: null,
    requests: null,
  });
});

test("names: the month's first, cents as dollars, a product from a line item, a model's name", () => {
  assert.equal(monthStart(now), "2026-10-01");
  assert.equal(dollars(12.5), "$0.13");
  assert.equal(dollars(123456), "$1,234.56");
  assert.equal(openAiProduct("gpt-image-1 image, output"), "gpt-image-1");
  assert.equal(openAiProduct("gpt-4o-mini-2024-07-18, cached input"), "gpt-4o-mini");
  assert.equal(openAiProduct("gpt-image-1-2025-04-23"), "gpt-image-1");
  assert.equal(openAiProduct("text-embedding-3-small"), "text-embedding-3-small");
  assert.equal(modelName("claude-haiku-5-5"), "Haiku 5.5");
  assert.equal(modelName("claude-haiku-4-5-20251001"), "Haiku 4.5");
  assert.equal(modelName("gpt-image-1"), "gpt-image-1");
});
