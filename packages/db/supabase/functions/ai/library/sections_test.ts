import { assertEquals, assertThrows } from "@std/assert";
import { AiError } from "../errors.ts";
import { loadSections, scopeOf } from "./sections.ts";

Deno.test("an unavailable section list never widens a Scripture search", async () => {
  Deno.env.set("SUPABASE_URL", "http://db.test");
  Deno.env.set("SUPABASE_ANON_KEY", "anon");
  const real = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response("unavailable", { status: 500 });
    await loadSections();
    assertEquals(assertThrows(() => scopeOf("scripture"), AiError).kind, "upstream");
    assertEquals(scopeOf(null).id, "everything");
    assertEquals(scopeOf("everything").id, "everything");

    globalThis.fetch = async () =>
      Response.json([{ slug: "scripture", title: "Scripture", description: "", position: 1 }]);
    await loadSections();
    assertEquals(scopeOf("scripture").id, "scripture");
    assertEquals(scopeOf("unknown").id, "everything");
  } finally {
    globalThis.fetch = real;
  }
});
