import { assertEquals } from "@std/assert";
import { forgetQueries } from "./library/search.ts";
import { ReaderTranslation } from "./reader-translation.ts";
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

Deno.test("verses read for a reader of another translation come in it as well", async () => {
  const original = globalThis.fetch;
  const asked: string[] = [];
  Deno.env.set("SUPABASE_URL", "http://127.0.0.1:8000");
  Deno.env.set("SUPABASE_ANON_KEY", "test");
  globalThis.fetch = ((input, init) => {
    const { url } = input instanceof Request ? input : new Request(input, init);
    asked.push(url);
    return Promise.resolve(
      Response.json(
        url.includes("/quran_verses")
          ? [{ verse_id: "1:1", verse_number: 1, english: "In the name", french: "Au nom\u00b1" }]
          : [],
      ),
    );
  }) as typeof fetch;
  try {
    const signal = new AbortController().signal;
    const context: ToolContext = {
      given: [],
      describe: () => "",
      verseCount: () => 7,
      includePrivate: false,
      reader: new ReaderTranslation("french", signal),
      signal,
    };
    assertEquals(
      await runTool("read_verses", { chapter: 1, from: 1, to: 1 }, context),
      "(1:1) In the name\nIn French, as the reader's card shows it: Au nom",
    );
    assertEquals(
      new URL(asked[0] ?? "").searchParams.get("select"),
      "verse_id,verse_number,english,french",
    );
  } finally {
    globalThis.fetch = original;
  }
});
