import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { plainState, type ReaderState } from "./href.ts";
import { type LinkMarks, linkAction } from "./links.ts";
import { quranWork } from "./work.ts";

const origin = "https://wikisubmission.org";
const at = (href: string) => new URL(href, origin);
const none: LinkMarks = { step: false, inContext: false, reference: false };
const follow = (
  href: string,
  here: string,
  level: number | "base",
  marks: Partial<LinkMarks> = {},
  state: ReaderState = plainState,
) => linkAction(quranWork, at(href), at(here), level, state, { ...none, ...marks });

describe("the reader's link rule", () => {
  test("1. on the front page a link opens its page, in the page's languages", () => {
    assert.deepEqual(follow("/quran/2", "/quran", "base"), { kind: "go", href: "/quran/2" });
    assert.deepEqual(
      follow("/quran/2", "/quran?t=french", "base", {}, { ...plainState, primary: "french" }),
      { kind: "go", href: "/quran/2?t=french" },
    );
  });

  test("2. a link that only changes the sheets shows them; a step replaces the top one", () => {
    assert.deepEqual(follow("/quran/2?open=verse:2:255", "/quran/2", 0), {
      kind: "sheets",
      href: "/quran/2?open=verse:2:255",
      replace: false,
    });
    assert.deepEqual(
      follow("/quran/2?open=verse:2:256", "/quran/2?open=verse:2:255", 1, { step: true }),
      { kind: "sheets", href: "/quran/2?open=verse:2:256", replace: true },
    );
  });

  test("3. a verse of another sura raises its sheet; in context, the sura's", () => {
    const verse = { kind: "raise", overlay: { kind: "verse", chapter: 3, verse: 64 } };
    assert.deepEqual(follow("/quran/3?verse=64", "/quran/2", 0), verse);
    assert.deepEqual(follow("/quran/3?verse=64", "/quran/2", 2), verse);
    assert.deepEqual(follow("/quran/3?verse=64", "/quran/search?q=x", 0, { inContext: true }), {
      kind: "raise",
      overlay: { kind: "sura", chapter: 3, verse: 64 },
    });
    assert.deepEqual(follow("/quran/3", "/quran/search?q=x", 0, { inContext: true }), {
      kind: "raise",
      overlay: { kind: "sura", chapter: 3 },
    });
  });

  test("3. a link naming its sheet raises it, in context too", () => {
    assert.deepEqual(
      follow("/quran/74?open=verse:74:30", "/search?q=nineteen", 0, { inContext: true }),
      { kind: "raise", overlay: { kind: "verse", chapter: 74, verse: 30 } },
    );
  });

  test("3. a verse of the page's own sura raises its sheet from a sheet, or from a footnote", () => {
    const verse = { kind: "raise", overlay: { kind: "verse", chapter: 2, verse: 25 } };
    assert.deepEqual(follow("/quran/2?verse=25", "/quran/2?open=chat&open=verse:2:30", 2), verse);
    assert.deepEqual(follow("/quran/2?verse=25", "/quran/2", 0, { reference: true }), verse);
    // Anything else on the page itself lands there, as a link in a browser tab does.
    assert.deepEqual(follow("/quran/2?verse=25", "/quran/2", 0), {
      kind: "go",
      href: "/quran/2?verse=25",
    });
  });

  test("4. a document raises its sheet from a sheet, a footnote or a result", () => {
    assert.deepEqual(follow("/quran/appendices/19", "/quran/2", 1), {
      kind: "raise",
      overlay: { kind: "document", number: 19 },
    });
    assert.deepEqual(follow("/quran/introduction", "/quran/2", 0, { reference: true }), {
      kind: "raise",
      overlay: { kind: "document", number: 0 },
    });
    assert.deepEqual(
      follow("/quran/appendices/19?block=4", "/quran/search?q=x", 0, { inContext: true }),
      { kind: "raise", overlay: { kind: "document", number: 19, block: 4 } },
    );
    assert.deepEqual(follow("/quran/appendices/19", "/quran/2", 0), {
      kind: "go",
      href: "/quran/appendices/19",
    });
  });

  test("5. from a sheet another page opens as a new tab", () => {
    assert.deepEqual(follow("/quran/search?q=mercy", "/quran/2", 1), {
      kind: "tab",
      href: "/quran/search?q=mercy",
    });
  });

  test("6. on the page itself a link replaces it", () => {
    assert.deepEqual(follow("/quran/3", "/quran/2", 0), { kind: "go", href: "/quran/3" });
  });

  test("a row in Bookmarks' sheet opens what it keeps over the sheets, or as a new tab", () => {
    const here = "/quran/2?open=verse:2:255&open=bookmarks";
    assert.deepEqual(follow("/quran/3?verse=64", here, 2), {
      kind: "raise",
      overlay: { kind: "verse", chapter: 3, verse: 64 },
    });
    assert.deepEqual(follow("/quran/appendices/19", here, 2), {
      kind: "raise",
      overlay: { kind: "document", number: 19 },
    });
    assert.deepEqual(follow("/quran/3", here, 2), { kind: "tab", href: "/quran/3" });
    assert.equal(follow("/library/work/a-work", here, 2), null);
  });

  test("leaves other sites, other pages of the site and a hash on this address alone", () => {
    assert.equal(follow("https://example.org/quran/2", "/quran/2", 0), null);
    assert.equal(follow("/about", "/quran/2", 1), null);
    assert.equal(follow("/quran/2#2:255", "/quran/2", 0), null);
  });

  test("a sheet the work does not raise opens its page instead", () => {
    const work = { ...quranWork, overlays: new Set(["chat"] as const) };
    assert.deepEqual(
      linkAction(work, at("/quran/3?verse=64"), at("/quran/2"), 1, plainState, none),
      { kind: "tab", href: "/quran/3?verse=64" },
    );
  });

  test("a verse past the sura's end is a link to the sura", () => {
    assert.deepEqual(follow("/quran/1?verse=30", "/quran/2", 1), {
      kind: "tab",
      href: "/quran/1?verse=30",
    });
    assert.deepEqual(follow("/quran/1?verse=30", "/quran/search?q=x", 0, { inContext: true }), {
      kind: "raise",
      overlay: { kind: "sura", chapter: 1 },
    });
  });

  test("reads a link's verse as the page reads it", () => {
    assert.deepEqual(follow("/quran/3?verse=1e2", "/quran/2", 1), {
      kind: "raise",
      overlay: { kind: "verse", chapter: 3, verse: 1 },
    });
  });
});
