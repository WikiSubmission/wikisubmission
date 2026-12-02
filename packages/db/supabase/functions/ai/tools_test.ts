import { assertEquals } from "@std/assert";
import { forgetQueries } from "./library/search.ts";
import { runTool, type ToolContext } from "./tools.ts";

Deno.test("a work conversation cannot read verses from another work", async () => {
  const original = globalThis.fetch;
  let fetched = false;
  globalThis.fetch = (() => {
    fetched = true;
    throw new Error("Unexpected network request");
  }) as typeof fetch;
  try {
    const context: ToolContext = {
      given: [],
      describe: () => "",
      verseCount: () => 7,
      includePrivate: false,
      work: "00000000-0000-4000-8000-000000000081",
      signal: new AbortController().signal,
    };
    assertEquals(
      await runTool("read_verses", { chapter: 1 }, context),
      "This conversation is limited to the selected Library work.",
    );
    assertEquals(fetched, false);
  } finally {
    globalThis.fetch = original;
  }
});
Deno.test("a model search keeps the work restriction even when it asks for other sources", async () => {
  const original = globalThis.fetch;
  const seen: Array<Record<string, unknown>> = [];
  Deno.env.set("SUPABASE_URL", "http://127.0.0.1:8000");
  Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "test");
  Deno.env.delete("OPENAI_API_KEY");
  forgetQueries();
  globalThis.fetch = (async (input, init) => {
    const request = input instanceof Request ? input : new Request(input, init);
    seen.push(await request.json());
    return Response.json([]);
  }) as typeof fetch;
  const work = "00000000-0000-4000-8000-000000000081";
  try {
    const context: ToolContext = {
      given: [],
      describe: () => "",
      verseCount: () => 7,
      includePrivate: false,
      work,
      signal: new AbortController().signal,
    };
    await runTool(
      "search_library",
      { query: "Charity", sources: ["books", "recordings"] },
      context,
    );
    assertEquals(seen.length, 1);
    assertEquals(seen[0]?.p_only_work, work);
    assertEquals(seen[0]?.p_include_private, false);
  } finally {
    globalThis.fetch = original;
  }
});
