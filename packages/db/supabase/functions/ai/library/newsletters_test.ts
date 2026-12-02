import { assertEquals } from "@std/assert";
import { completePdf, newsletterIssues, newsletterPage, readNewsletters } from "./newsletters.ts";
import type { Source } from "./sources.ts";

Deno.test("newsletter archive combines HTML, PDF-only and bonus issues without merging them", () => {
  const issues = newsletterIssues(
    '<a href="1990/jan/page1.html">January</a><a href="1990/jan_2/page1.html">Bonus</a><a href="1990/jan/page2.html">Page two</a>',
    '<a href="1990/pdf/SP1990jan.pdf">January</a><a href="/publications/books/SP/1990/pdf/SP1990jan_special_issue.pdf">Bonus</a><a href="1991/pdf/SP1991feb.pdf">February</a>',
  );
  assertEquals(
    issues.map((i) => i.key),
    ["1990-jan", "1990-jan_2", "1991-feb"],
  );
  assertEquals(issues[0]?.url?.endsWith("jan/page1.html"), true);
  assertEquals(issues[0]?.pdf?.endsWith("SP1990jan.pdf"), true);
  assertEquals(issues[1]?.bonus, true);
});
Deno.test("newsletter HTML includes headings and articles, excluding site chrome", () => {
  const text = newsletterPage(`
    <!-- InstanceBeginEditable name="doctitle" --><title>Site name</title><!-- InstanceEndEditable -->
    <!-- InstanceBeginEditable name="editPage1Title" --><h1>Article title</h1><!-- InstanceEndEditable -->
    <!-- InstanceBeginEditable name="editPage1Article" --><p>Complete article.</p><!-- InstanceEndEditable -->
    <!-- InstanceBeginEditable name="editPages" --><a href="page2.html">Next page</a><!-- InstanceEndEditable -->`);
  assertEquals(
    text.map((p) => p.text),
    ["Article title", "Complete article."],
  );
});
Deno.test("newsletter pieces keep what they were: titles, verses, section heads, continuations", () => {
  const pieces = newsletterPage(`
    <!-- InstanceBeginEditable name="editPage1Title" --><h1 align="center"><strong>Righteousness</strong></h1><!-- InstanceEndEditable -->
    <!-- InstanceBeginEditable name="editPage1Article" -->
    <p>God gives us the definition:</p>
    <p class="verse" align="center">Righteousness Defined</p>
    <p class="verse">[<a href="/quran/noframes/ch2.html#177">2:177</a>] Righteousness is not turning your faces.</p>
    <p class="contd">Cont'd on page 2</p>
    <!-- InstanceEndEditable -->`);
  assertEquals(pieces, [
    { text: "Righteousness", shape: "heading", level: 1 },
    { text: "God gives us the definition:", shape: "paragraph" },
    { text: "Righteousness Defined", shape: "heading", level: 3 },
    { text: "[2:177] Righteousness is not turning your faces.", shape: "quote" },
    { text: "Cont'd on page 2", shape: "continued" },
  ]);
});
Deno.test("unavailable archive entries are reported, while HTML pages keep their locations and editor", async () => {
  const original = globalThis.fetch;
  const source: Source = { id: "newsletters", kind: "newsletter", settings: {}, unavailable: [] };
  globalThis.fetch = ((input: string | URL | Request) => {
    const url = String(input);
    if (url.endsWith("index.html") && !url.endsWith("tab_index.html"))
      return Promise.resolve(
        new Response(
          '<a href="1988/may_2/page1.html">Bonus</a><a href="2026/dec/page1.html">December</a>',
        ),
      );
    if (url.endsWith("tab_index.html")) return Promise.resolve(new Response(""));
    if (url.includes("2026/dec")) return Promise.resolve(new Response("", { status: 404 }));
    return Promise.resolve(
      new Response(
        '<!-- InstanceBeginEditable name="editPage1Article" --><p>Words from the issue.</p><!-- InstanceEndEditable -->',
      ),
    );
  }) as typeof fetch;
  try {
    const docs = [];
    for await (const doc of readNewsletters(source, () => Promise.resolve([]))) docs.push(doc);
    assertEquals(docs.length, 1);
    assertEquals(docs[0]?.key, "1988-may_2");
    assertEquals(docs[0]?.meta?.editor, "Dr. Rashad Khalifa");
    assertEquals(docs[0]?.meta?.author, "International Community of Submitters");
    assertEquals((await docs[0]?.material?.())?.[0]?.page, "1");
    assertEquals(source.unavailable?.[0]?.key, "2026-dec");
  } finally {
    globalThis.fetch = original;
  }
});

Deno.test("the older newsletter layout retains its article without the page navigation", () => {
  const pieces = newsletterPage(
    '<div id="top_nav">Page 1</div><div class="title_sp"><h1>Equality</h1></div><div class="mid_body"><p>Article text.</p></div><div id="bottom_nav">Next page</div></body>',
  );
  assertEquals(
    pieces.map((p) => p.text),
    ["Equality", "Article text."],
  );
});
Deno.test("a continuation page in the older layout reads from its columns", () => {
  const pieces = newsletterPage(
    '<div id="top_nav">Page 2</div><div class="mid_body"><div class="col01"><p>Continued.</p></div></div><div id="bot_nav">Next page</div></body>',
  );
  assertEquals(
    pieces.map((p) => p.text),
    ["Continued."],
  );
});

Deno.test("a PDF cut off by the publisher is not kept as a stored copy", () => {
  const whole = new TextEncoder().encode("%PDF-1.3\n1 0 obj\n<<>>\nendobj\ntrailer\n%%EOF\n");
  assertEquals(completePdf(whole), true);
  assertEquals(completePdf(whole.slice(0, 20)), false);
  assertEquals(completePdf(new TextEncoder().encode("<html>not a pdf %%EOF")), false);
});
