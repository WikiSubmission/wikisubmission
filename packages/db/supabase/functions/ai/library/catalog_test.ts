import { assertEquals } from "@std/assert";
import { catalogCandidate, shelving } from "./catalog-import.ts";
import { materialPassages } from "./catalog-reader.ts";

Deno.test("catalog imports full text once and keeps its typed boundaries", async () => {
  const candidate = await catalogCandidate(
    { id: "books", kind: "book", settings: {} },
    {
      key: "book",
      title: "Book",
      url: "https://example.org/book.pdf",
      meta: {
        author: "A writer",
        publisher: "A publisher",
        note: "Read quoted objections as the critics' views.",
      },
      material: () =>
        Promise.resolve([
          { body: "The first page.", location_kind: "page", page: "1" },
          { body: "The second page.", location_kind: "page", page: "2" },
        ]),
      passages: () => {
        throw new Error("Overlapping passages are not import material");
      },
    },
  );
  assertEquals(candidate.publisher, "A publisher");
  assertEquals(candidate.format, "book");
  assertEquals(candidate.description, "Read quoted objections as the critics' views.");
  assertEquals(
    candidate.parts.map((p) => [p.position, p.body, p.page]),
    [
      [0, "The first page.", "1"],
      [1, "The second page.", "2"],
    ],
  );
  assertEquals(
    materialPassages(candidate.parts, "Book").map((p) => p.locator),
    ["Page 1", "Page 2"],
  );
});
Deno.test("a Quran catalog reference hashes verses and commentary without copying them", async () => {
  const candidate = await catalogCandidate(
    { id: "quran", kind: "quran", settings: {} },
    {
      key: "sura-1",
      title: "Sura 1",
      meta: { chapter: 1 },
      material: () =>
        Promise.resolve([
          { body: "Verse", location_kind: "verse", chapter: 1, verse: 1, authority: "scripture" },
          {
            body: "Commentary",
            location_kind: "footnote",
            chapter: 1,
            verse: 1,
            authority: "primary",
          },
        ]),
      passages: () => Promise.resolve([]),
    },
  );
  assertEquals(candidate.parts, []);
  assertEquals(candidate.domain_ref, { kind: "chapter", chapter: 1 });
  assertEquals(typeof candidate.meta.domain_hash, "string");
});
Deno.test("uncredited newsletter text stays unresolved and gaps are recorded", async () => {
  const candidate = await catalogCandidate(
    { id: "newsletters", kind: "newsletter", settings: {} },
    {
      key: "issue",
      title: "Issue",
      material: () =>
        Promise.resolve([
          { body: "", location_kind: "page", page: "1" },
          { body: "An article.", location_kind: "page", page: "2" },
        ]),
      passages: () => Promise.resolve([]),
    },
  );
  assertEquals(candidate.author, "");
  // A source's kind names its works' kind: an issue is a newsletter, never a document.
  assertEquals(candidate.format, "newsletter");
  assertEquals(candidate.parts[0]?.page, "2");
  assertEquals(candidate.meta.missing_text_parts, 1);
});

Deno.test("works are shelved by where they come from, with titles and dates their shelf reads", () => {
  const audio = shelving("recording", "Audio: #12 (PL2)", { category: "audios" });
  assertEquals(audio.shelf.section.slug, "archives");
  assertEquals(audio.shelf.series?.slug, "audio");
  assertEquals(audio.title, "Audio 12 (PL2)");
  assertEquals(audio.position, 12);
  const sermon = shelving("recording", "Sermon: 1988 Mar", { category: "sermons" });
  assertEquals(sermon.title, "Sermon, March 1988");
  assertEquals(sermon.published_on, "1988-03-01");
  assertEquals(
    shelving("recording", "Program: King of Chaos", { category: "programs" }).title,
    "King of Chaos",
  );
  const post = shelving("post", "Mercy", { blog: "Quran Talk", published: "2014-11-25T10:00:00" });
  assertEquals(post.shelf.section.slug, "community");
  assertEquals(post.shelf.series?.title, "Quran Talk Blog");
  assertEquals(post.shelf.series?.sort, "date_desc");
  assertEquals(post.published_on, "2014-11-25");
  const issue = shelving("newsletter", "Submitters Perspective, May 1988", {
    published: "1988-05-01",
  });
  assertEquals(issue.shelf.series?.slug, "newsletters");
  assertEquals(shelving("book", "Quran, Hadith, and Islam", {}).shelf.series, null);
  assertEquals(shelving("quran", "Sura 2", { chapter: 2 }).position, 2);
});

Deno.test("a transcript's silent moment is no missing text", async () => {
  const candidate = await catalogCandidate(
    { id: "recordings", kind: "recording", settings: {} },
    {
      key: "talk",
      title: "Audio: #1",
      meta: { category: "audios" },
      material: () =>
        Promise.resolve([
          { body: "Words.", location_kind: "time", start_seconds: 0 },
          { body: " ", location_kind: "time", start_seconds: 4 },
        ]),
      passages: () => Promise.resolve([]),
    },
  );
  assertEquals(candidate.meta.missing_text_parts, undefined);
  assertEquals(candidate.format, "recording");
});
